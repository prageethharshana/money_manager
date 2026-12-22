import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useUser } from '@/features/auth/useAuth'
import { toCents, type Currency } from '@/lib/money'
import type { DateRange } from '@/lib/dates'
import type { Category } from '@/features/categories/api'
import type { Tables } from '@/types/database'

export type CategoryBudget = Tables<'budgets'>

/** Category spending limits that apply every month (month IS NULL). */
export function useCategoryBudgets(currency: Currency) {
  const user = useUser()
  return useQuery({
    queryKey: ['budgets', user.id, currency],
    queryFn: async () => {
      const { data, error } = await supabase.from('budgets').select('*').is('month', null).eq('currency', currency)
      if (error) throw error
      return data
    },
  })
}

export function useSaveCategoryBudget() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (b: { id?: string; category_id: string; amount_limit: number; currency: Currency }) => {
      const { id, ...input } = b
      const query = id
        ? supabase.from('budgets').update(input).eq('id', id)
        : supabase.from('budgets').insert({ ...input, month: null })
      const { error } = await query
      if (error) throw new Error(error.code === '23505' ? 'This category already has a limit.' : error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['budgets'] }),
  })
}

export function useDeleteCategoryBudget() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('budgets').delete().eq('id', id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['budgets'] }),
  })
}

/** Expense per category for a date range, in cents. */
export function useCategorySpending(currency: Currency, range: DateRange) {
  const user = useUser()
  return useQuery({
    queryKey: ['transactions', user.id, 'category-spending', currency, range.from, range.to],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('category_spending', {
        p_currency: currency,
        p_from: range.from,
        p_to: range.to,
      })
      if (error) throw error
      return data.map((r) => ({ categoryId: r.category_id, total: toCents(r.total), count: r.tx_count }))
    },
  })
}

/** Rolls sub-category spending up into the parent: Map<parentId | 'none', cents>. */
export function useSpendingByParent(spending: { categoryId: string | null; total: number }[] | undefined, categories: Category[]) {
  return useMemo(() => {
    const parentOf = new Map(categories.map((c) => [c.id, c.parent_id ?? c.id]))
    const out = new Map<string, number>()
    for (const s of spending ?? []) {
      const key = s.categoryId ? (parentOf.get(s.categoryId) ?? s.categoryId) : 'none'
      out.set(key, (out.get(key) ?? 0) + s.total)
    }
    return out
  }, [spending, categories])
}

export type BudgetStatus = 'good' | 'warn' | 'over'

export function budgetStatus(spent: number, limit: number): BudgetStatus {
  if (limit <= 0) return spent > 0 ? 'over' : 'good'
  const r = spent / limit
  return r >= 1 ? 'over' : r >= 0.8 ? 'warn' : 'good'
}
