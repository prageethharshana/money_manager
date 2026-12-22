import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useUser } from '@/features/auth/useAuth'
import { invalidateMoneyQueries } from '@/features/accounts/api'
import { toCents } from '@/lib/money'
import type { Tables, TablesInsert } from '@/types/database'

export type Transaction = Tables<'transactions'>
export type TransactionType = Transaction['type']
export type TransactionInput = Pick<
  TablesInsert<'transactions'>,
  'date' | 'amount' | 'type' | 'category_id' | 'account_id' | 'to_account_id' | 'to_amount' | 'merchant' | 'description' | 'note' | 'investment_id'
>

export interface TransactionFilters {
  search: string
  from?: string
  to?: string
  type?: TransactionType
  accountId?: string
  /** category ids to match (a parent is expanded to include its children); 'none' = uncategorised */
  categoryIds?: string[] | 'none'
  minAmount?: string
  maxAmount?: string
}

export const EMPTY_FILTERS: TransactionFilters = { search: '' }
const PAGE_SIZE = 50

/** Strip characters that have meaning in PostgREST filter syntax. */
const cleanSearch = (s: string) => s.replace(/[,()%*\\:"]/g, ' ').trim()

export function useTransactions(filters: TransactionFilters) {
  const user = useUser()
  return useInfiniteQuery({
    queryKey: ['transactions', user.id, filters],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      let q = supabase
        .from('transactions')
        .select('*')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
        .range(pageParam * PAGE_SIZE, pageParam * PAGE_SIZE + PAGE_SIZE - 1)

      const search = cleanSearch(filters.search)
      if (search) q = q.or(`merchant.ilike.*${search}*,description.ilike.*${search}*,note.ilike.*${search}*`)
      if (filters.from) q = q.gte('date', filters.from)
      if (filters.to) q = q.lte('date', filters.to)
      if (filters.type) q = q.eq('type', filters.type)
      if (filters.accountId) q = q.or(`account_id.eq.${filters.accountId},to_account_id.eq.${filters.accountId}`)
      if (filters.categoryIds === 'none') q = q.is('category_id', null).neq('type', 'transfer')
      else if (filters.categoryIds?.length) q = q.in('category_id', filters.categoryIds)
      if (filters.minAmount) q = q.gte('amount', Number(filters.minAmount))
      if (filters.maxAmount) q = q.lte('amount', Number(filters.maxAmount))

      const { data, error } = await q
      if (error) throw error
      return data
    },
    getNextPageParam: (lastPage, pages) => (lastPage.length === PAGE_SIZE ? pages.length : undefined),
  })
}

export function useSaveTransaction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: TransactionInput & { id?: string }) => {
      const query = id
        ? supabase.from('transactions').update(input).eq('id', id)
        : supabase.from('transactions').insert({ ...input, source: 'manual' })
      const { data, error } = await query.select().single()
      if (error) throw new Error(error.message)
      return data
    },
    onSuccess: () => invalidateMoneyQueries(qc),
  })
}

export function useDeleteTransactions() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase.from('transactions').delete().in('id', ids)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => invalidateMoneyQueries(qc),
  })
}

export function useRecategorise() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ ids, categoryId }: { ids: string[]; categoryId: string | null }) => {
      const { error } = await supabase.from('transactions').update({ category_id: categoryId }).in('id', ids)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => invalidateMoneyQueries(qc),
  })
}

/** Signed effect of a transaction on one account, in cents (for daily totals). */
export function signedCents(t: Transaction): number {
  const c = toCents(t.amount)
  if (t.type === 'income') return c
  if (t.type === 'expense') return -c
  return 0
}
