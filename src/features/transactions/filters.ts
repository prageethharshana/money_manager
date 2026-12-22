import { withDescendants, type Category } from '@/features/categories/api'
import { periodRange, toISODate, type DateRange } from '@/lib/dates'
import type { TransactionFilters, TransactionType } from '@/features/transactions/api'

/** What the filter UI edits. categoryId is expanded to include sub-categories before querying. */
export interface UiFilters {
  search: string
  from?: string
  to?: string
  type?: TransactionType
  accountId?: string
  categoryId?: string | 'none'
  minAmount?: string
  maxAmount?: string
}

export const EMPTY_UI_FILTERS: UiFilters = { search: '' }

export function toQueryFilters(ui: UiFilters, categories: Category[]): TransactionFilters {
  const { categoryId, ...rest } = ui
  return {
    ...rest,
    categoryIds: !categoryId ? undefined : categoryId === 'none' ? 'none' : withDescendants(categories, categoryId),
  }
}

/** Number of active filters, not counting the search box. */
export function activeFilterCount(f: UiFilters): number {
  return [f.from || f.to, f.type, f.accountId, f.categoryId, f.minAmount || f.maxAmount].filter(Boolean).length
}

export type DatePreset = 'this-period' | 'last-period' | 'last-3' | 'this-year'

export function presetRange(preset: DatePreset, monthStartDay: number): DateRange {
  const now = new Date()
  switch (preset) {
    case 'this-period':
      return periodRange(now, monthStartDay)
    case 'last-period':
      return periodRange(now, monthStartDay, -1)
    case 'last-3':
      return { from: periodRange(now, monthStartDay, -2).from, to: periodRange(now, monthStartDay).to }
    case 'this-year':
      return { from: `${now.getFullYear()}-01-01`, to: toISODate(new Date(now.getFullYear(), 11, 31)) }
  }
}
