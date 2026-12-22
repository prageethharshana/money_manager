import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useUser } from '@/features/auth/useAuth'
import type { Tables, TablesInsert } from '@/types/database'
import { checkAlertsSoon } from '@/features/notifications/push'

export type Account = Tables<'accounts'>
export type AccountInput = Pick<
  TablesInsert<'accounts'>,
  'name' | 'type' | 'currency' | 'opening_balance' | 'icon' | 'color' | 'archived'
>

export const ACCOUNT_TYPES: { value: Account['type']; label: string; icon: string }[] = [
  { value: 'bank', label: 'Bank account', icon: 'landmark' },
  { value: 'cash', label: 'Cash', icon: 'wallet' },
  { value: 'credit_card', label: 'Credit card', icon: 'credit-card' },
  { value: 'savings', label: 'Savings', icon: 'piggy-bank' },
  { value: 'wallet', label: 'E-wallet', icon: 'smartphone' },
  { value: 'other', label: 'Other', icon: 'coins' },
]

export function useAccounts() {
  const user = useUser()
  return useQuery({
    queryKey: ['accounts', user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('accounts')
        .select('*')
        .order('archived')
        .order('sort_order')
        .order('name')
      if (error) throw error
      return data
    },
  })
}

/** Accounts as a lookup map — for rendering transaction rows. */
export function useAccountMap() {
  const { data } = useAccounts()
  return useMemo(() => new Map((data ?? []).map((a) => [a.id, a])), [data])
}

/** Everything whose numbers depend on accounts or transactions. */
export function invalidateMoneyQueries(qc: ReturnType<typeof useQueryClient>) {
  checkAlertsSoon()
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['accounts'] }),
    qc.invalidateQueries({ queryKey: ['account-balances'] }),
    qc.invalidateQueries({ queryKey: ['transactions'] }),
  ])
}

export function useSaveAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: AccountInput & { id?: string }) => {
      const query = id
        ? supabase.from('accounts').update(input).eq('id', id)
        : supabase.from('accounts').insert(input)
      const { data, error } = await query.select().single()
      if (error) throw friendlyAccountError(error)
      return data
    },
    onSuccess: () => invalidateMoneyQueries(qc),
  })
}

export function useDeleteAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('accounts').delete().eq('id', id)
      if (error) throw friendlyAccountError(error)
    },
    onSuccess: () => invalidateMoneyQueries(qc),
  })
}

function friendlyAccountError(error: { code?: string; message: string }) {
  if (error.code === '23505') return new Error('You already have an account with this name.')
  if (error.code === '23503') return new Error('This account has transactions, so it cannot be deleted. Archive it instead.')
  return new Error(error.message)
}
