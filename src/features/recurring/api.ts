import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useUser } from '@/features/auth/useAuth'
import { invalidateMoneyQueries } from '@/features/accounts/api'
import type { Tables, TablesInsert } from '@/types/database'

export type Recurring = Tables<'recurring_transactions'>
export type RecurringInput = Pick<
  TablesInsert<'recurring_transactions'>,
  | 'name'
  | 'type'
  | 'amount'
  | 'to_amount'
  | 'category_id'
  | 'account_id'
  | 'to_account_id'
  | 'merchant'
  | 'note'
  | 'frequency'
  | 'interval_count'
  | 'start_date'
  | 'next_due_date'
  | 'end_date'
  | 'auto_create'
  | 'active'
>

export const FREQUENCIES: { value: Recurring['frequency']; label: string; unit: string }[] = [
  { value: 'daily', label: 'Daily', unit: 'day' },
  { value: 'weekly', label: 'Weekly', unit: 'week' },
  { value: 'monthly', label: 'Monthly', unit: 'month' },
  { value: 'yearly', label: 'Yearly', unit: 'year' },
]

export function frequencyText(r: Pick<Recurring, 'frequency' | 'interval_count'>): string {
  const f = FREQUENCIES.find((x) => x.value === r.frequency)!
  return r.interval_count === 1 ? f.label : `Every ${r.interval_count} ${f.unit}s`
}

export function useRecurring() {
  const user = useUser()
  return useQuery({
    queryKey: ['recurring', user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('recurring_transactions').select('*').order('next_due_date')
      if (error) throw error
      return data
    },
  })
}

export function useSaveRecurring() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: RecurringInput & { id?: string }) => {
      const q = id
        ? supabase.from('recurring_transactions').update(input).eq('id', id)
        : supabase.from('recurring_transactions').insert(input)
      const { error } = await q
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recurring'] }),
  })
}

export function useDeleteRecurring() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('recurring_transactions').delete().eq('id', id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recurring'] }),
  })
}

/** "Add now" (creates the transaction for the due date) or "Skip" (just moves to the next date). */
export function usePostRecurring() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, skip }: { id: string; skip: boolean }) => {
      const { error } = await supabase.rpc('post_recurring', { p_id: id, p_skip: skip })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ['recurring'] }), invalidateMoneyQueries(qc)]),
  })
}

/** Creates all due auto-create items. Called once when the app opens. */
export async function processRecurring(): Promise<number> {
  const { data, error } = await supabase.rpc('process_recurring')
  if (error) throw error
  return data ?? 0
}
