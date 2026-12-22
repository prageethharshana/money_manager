import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useUser } from '@/features/auth/useAuth'
import { invalidateMoneyQueries } from '@/features/accounts/api'
import { toCents } from '@/lib/money'
import { periodRange } from '@/lib/dates'
import { usePlanTimeline } from '@/features/plan/api'
import { totals } from '@/features/plan/compute'
import type { Tables, TablesInsert } from '@/types/database'

export type Investment = Tables<'investments'>
export type Allocation = Tables<'investment_allocations'>
export type InvestmentKind = Investment['kind']

export const INVESTMENT_KINDS: { value: InvestmentKind; label: string; icon: string }[] = [
  { value: 'unit_trust', label: 'Unit trust', icon: 'trending-up' },
  { value: 'stocks', label: 'Shares / stocks', icon: 'building-2' },
  { value: 'fixed_deposit', label: 'Fixed deposit', icon: 'landmark' },
  { value: 'treasury', label: 'T-bills / bonds', icon: 'banknote' },
  { value: 'gold', label: 'Gold', icon: 'coins' },
  { value: 'crypto', label: 'Crypto', icon: 'circle-dollar-sign' },
  { value: 'property', label: 'Property', icon: 'house' },
  { value: 'other', label: 'Other', icon: 'piggy-bank' },
]
export const kindInfo = (k: InvestmentKind) => INVESTMENT_KINDS.find((x) => x.value === k) ?? INVESTMENT_KINDS[7]

export function useInvestments() {
  const user = useUser()
  return useQuery({
    queryKey: ['investments', user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('investments').select('*').order('archived').order('sort_order').order('name')
      if (error) throw error
      return data
    },
  })
}

export function useAllocations() {
  const user = useUser()
  return useQuery({
    queryKey: ['investments', user.id, 'allocations'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('investment_allocations')
        .select('*')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

/** Income transactions linked to a holding. Under the 'transactions' key so it refreshes with them. */
export function useInvestmentReturns() {
  const user = useUser()
  return useQuery({
    queryKey: ['transactions', user.id, 'investment-returns'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .not('investment_id', 'is', null)
        .order('date', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export interface HoldingSummary {
  investment: Investment
  /** opening + allocations (cents) */
  invested: number
  returns: number
  returnsThisMonth: number
}

/** Per-holding figures plus the pool: planned in monthly plans vs allocated to holdings. */
export function useInvestmentOverview() {
  const investments = useInvestments()
  const allocations = useAllocations()
  const returns = useInvestmentReturns()
  const timeline = usePlanTimeline()

  const data = useMemo(() => {
    if (!investments.data || !allocations.data || !returns.data || !timeline.rows) return undefined
    const thisMonth = periodRange(new Date(), timeline.startDay)
    const holdings: HoldingSummary[] = investments.data.map((inv) => {
      const allocated = allocations.data.filter((a) => a.investment_id === inv.id).reduce((s, a) => s + toCents(a.amount), 0)
      const rets = returns.data.filter((t) => t.investment_id === inv.id)
      return {
        investment: inv,
        invested: toCents(inv.opening_amount) + allocated,
        returns: rets.reduce((s, t) => s + toCents(t.amount), 0),
        returnsThisMonth: rets
          .filter((t) => t.date >= thisMonth.from && t.date <= thisMonth.to)
          .reduce((s, t) => s + toCents(t.amount), 0),
      }
    })
    const planned = totals(timeline.rows).investment
    const allocated = allocations.data.reduce((s, a) => s + toCents(a.amount), 0)
    const opening = investments.data.reduce((s, i) => s + toCents(i.opening_amount), 0)
    return {
      holdings,
      planned,
      allocated,
      unallocated: planned - allocated,
      opening,
      /** everything in investments: opening amounts + all monthly-plan investment money */
      total: opening + planned,
      invested: opening + allocated,
      returns: holdings.reduce((s, h) => s + h.returns, 0),
      returnsThisMonth: holdings.reduce((s, h) => s + h.returnsThisMonth, 0),
    }
  }, [investments.data, allocations.data, returns.data, timeline.rows, timeline.startDay])

  return {
    data,
    currency: timeline.currency,
    startDay: timeline.startDay,
    allocations: allocations.data ?? [],
    returnTransactions: returns.data ?? [],
    isPending: investments.isPending || allocations.isPending || returns.isPending || timeline.isPending,
    error: investments.error ?? allocations.error ?? returns.error ?? timeline.error,
  }
}

export function useSaveInvestment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      ...input
    }: Pick<TablesInsert<'investments'>, 'name' | 'kind' | 'opening_amount' | 'color' | 'note' | 'archived'> & { id?: string }) => {
      const query = id ? supabase.from('investments').update(input).eq('id', id) : supabase.from('investments').insert(input)
      const { data, error } = await query.select().single()
      if (error) throw new Error(error.code === '23505' ? 'You already have an investment with this name.' : error.message)
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['investments'] }),
  })
}

export function useDeleteInvestment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('investments').delete().eq('id', id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ['investments'] }), invalidateMoneyQueries(qc)]),
  })
}

export function useSaveAllocation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      ...input
    }: Pick<TablesInsert<'investment_allocations'>, 'investment_id' | 'date' | 'amount' | 'note'> & { id?: string }) => {
      const query = id
        ? supabase.from('investment_allocations').update(input).eq('id', id)
        : supabase.from('investment_allocations').insert(input)
      const { error } = await query
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['investments'] }),
  })
}

export function useDeleteAllocation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('investment_allocations').delete().eq('id', id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['investments'] }),
  })
}
