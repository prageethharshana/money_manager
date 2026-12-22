import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useUser } from '@/features/auth/useAuth'
import type { Tables, TablesInsert } from '@/types/database'

export type Goal = Tables<'savings_goals'>
export type GoalInput = Pick<
  TablesInsert<'savings_goals'>,
  'name' | 'target_amount' | 'saved_amount' | 'account_id' | 'target_date' | 'color' | 'icon' | 'note' | 'archived'
>

export function useGoals() {
  const user = useUser()
  return useQuery({
    queryKey: ['goals', user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('savings_goals').select('*').order('archived').order('sort_order').order('created_at')
      if (error) throw error
      return data
    },
  })
}

export function useSaveGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: Partial<GoalInput> & { id?: string }) => {
      const q = id
        ? supabase.from('savings_goals').update(input).eq('id', id)
        : supabase.from('savings_goals').insert(input as GoalInput)
      const { error } = await q
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['goals'] }),
  })
}

export function useDeleteGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('savings_goals').delete().eq('id', id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['goals'] }),
  })
}

/** Months from now until a date (at least 1), for "save X per month". */
export function monthsUntil(dateISO: string): number {
  const [y, m] = dateISO.split('-').map(Number)
  const now = new Date()
  return Math.max(1, (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()))
}
