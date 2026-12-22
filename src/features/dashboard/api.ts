import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useUser } from '@/features/auth/useAuth'
import { useAccounts } from '@/features/accounts/api'
import { toCents, type Currency } from '@/lib/money'
import type { DateRange } from '@/lib/dates'

export function useTopMerchants(currency: Currency, range: DateRange, limit = 5) {
  const user = useUser()
  return useQuery({
    queryKey: ['transactions', user.id, 'top-merchants', currency, range.from, range.to, limit],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('merchant_spending', {
        p_currency: currency,
        p_from: range.from,
        p_to: range.to,
        p_limit: limit,
      })
      if (error) throw error
      return data.map((r) => ({ merchant: r.merchant, total: toCents(r.total), count: r.tx_count }))
    },
  })
}

export function useBiggestExpenses(currency: Currency, range: DateRange, limit = 5) {
  const user = useUser()
  const { data: accounts } = useAccounts()
  const accountIds = (accounts ?? []).filter((a) => a.currency === currency).map((a) => a.id)
  return useQuery({
    queryKey: ['transactions', user.id, 'biggest', currency, range.from, range.to, limit, accountIds.join()],
    enabled: !!accounts,
    queryFn: async () => {
      if (accountIds.length === 0) return []
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('type', 'expense')
        .in('account_id', accountIds)
        .gte('date', range.from)
        .lte('date', range.to)
        .order('amount', { ascending: false })
        .limit(limit)
      if (error) throw error
      return data
    },
  })
}
