import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useUser } from '@/features/auth/useAuth'
import { fromCents, toCents, type Currency } from '@/lib/money'

export function useAccountBalances() {
  const user = useUser()
  return useQuery({
    queryKey: ['account-balances', user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('account_balances').select('*')
      if (error) throw error
      return data
    },
  })
}

/** Sums balances per currency (LKR and USD are never added together). */
export function totalsByCurrency(rows: { currency: string | null; balance: number | string | null }[]) {
  const cents = new Map<Currency, number>()
  for (const r of rows) {
    const c = (r.currency ?? 'LKR') as Currency
    cents.set(c, (cents.get(c) ?? 0) + toCents(r.balance ?? 0))
  }
  return [...cents].map(([currency, total]) => ({ currency, total: fromCents(total) }))
}
