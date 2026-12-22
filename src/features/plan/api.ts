import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useUser } from '@/features/auth/useAuth'
import { useProfile } from '@/features/settings/useProfile'
import type { Currency } from '@/lib/money'
import type { TablesInsert } from '@/types/database'
import { buildTimeline, type BucketMove, type MonthlyPlan } from '@/features/plan/compute'

export type PlanInput = Pick<
  TablesInsert<'monthly_plans'>,
  'period_start' | 'income_override' | 'investment_amount' | 'epf_etf_amount' | 'budget_override' | 'carry_in_override' | 'note'
>

export function useMonthlyPlans() {
  const user = useUser()
  return useQuery({
    queryKey: ['monthly-plans', user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('monthly_plans').select('*').order('period_start')
      if (error) throw error
      return data
    },
  })
}

/** Income & expense per budget period (transactions query key, so it refreshes with them). */
export function usePeriodSummaries(currency: Currency | undefined, startDay: number | undefined) {
  const user = useUser()
  return useQuery({
    queryKey: ['transactions', user.id, 'period-summaries', currency, startDay],
    enabled: !!currency && !!startDay,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('period_summaries', { p_currency: currency!, p_start_day: startDay! })
      if (error) throw error
      return data
    },
  })
}

/** The full carry-over chain in the user's default currency. */
export function usePlanTimeline() {
  const profile = useProfile()
  const currency = profile.data?.default_currency as Currency | undefined
  const startDay = profile.data?.month_start_day
  const plans = useMonthlyPlans()
  const summaries = usePeriodSummaries(currency, startDay)
  const moves = useBucketMoves()

  const rows = useMemo(
    () =>
      plans.data && summaries.data && moves.data && startDay
        ? buildTimeline(plans.data, summaries.data, moves.data, startDay)
        : undefined,
    [plans.data, summaries.data, moves.data, startDay],
  )

  return {
    rows,
    currency: currency ?? 'LKR',
    startDay: startDay ?? 1,
    isPending: profile.isPending || plans.isPending || summaries.isPending || moves.isPending,
    error: profile.error ?? plans.error ?? summaries.error ?? moves.error,
  }
}

export function useSavePlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: PlanInput & { id?: string }) => {
      const query = id
        ? supabase.from('monthly_plans').update(input).eq('id', id)
        : supabase.from('monthly_plans').insert(input)
      const { data, error } = await query.select().single()
      if (error) throw new Error(error.message)
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['monthly-plans'] }),
  })
}

export function useDeletePlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (plan: MonthlyPlan) => {
      const { error } = await supabase.from('monthly_plans').delete().eq('id', plan.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['monthly-plans'] }),
  })
}

export function useBucketMoves() {
  const user = useUser()
  return useQuery({
    queryKey: ['monthly-plans', user.id, 'moves'],
    queryFn: async () => {
      const { data, error } = await supabase.from('bucket_moves').select('*').order('date').order('created_at')
      if (error) throw error
      return data
    },
  })
}

export type MoveInput = Pick<TablesInsert<'bucket_moves'>, 'date' | 'from_bucket' | 'to_bucket' | 'amount' | 'note'>

export function useSaveMove() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: MoveInput & { id?: string }) => {
      const query = id ? supabase.from('bucket_moves').update(input).eq('id', id) : supabase.from('bucket_moves').insert(input)
      const { error } = await query
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['monthly-plans'] }),
  })
}

export function useDeleteMove() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (move: BucketMove) => {
      const { error } = await supabase.from('bucket_moves').delete().eq('id', move.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['monthly-plans'] }),
  })
}
