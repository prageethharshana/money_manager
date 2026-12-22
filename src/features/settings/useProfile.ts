import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useUser } from '@/features/auth/useAuth'
import type { Tables, TablesUpdate } from '@/types/database'

export type Profile = Tables<'profiles'>

const profileKey = (userId: string) => ['profile', userId] as const

export function useProfile() {
  const user = useUser()
  return useQuery({
    queryKey: profileKey(user.id),
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('user_id', user.id).single()
      if (error) throw error
      return data
    },
  })
}

export function useUpdateProfile() {
  const user = useUser()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (patch: Pick<TablesUpdate<'profiles'>, 'display_name' | 'default_currency' | 'month_start_day' | 'notify_budget' | 'notify_recurring'>) => {
      const { data, error } = await supabase.from('profiles').update(patch).eq('user_id', user.id).select().single()
      if (error) throw error
      return data
    },
    onSuccess: (data) => qc.setQueryData(profileKey(user.id), data),
  })
}
