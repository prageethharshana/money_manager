import { memo } from 'react'
import { Check, Copy, Sparkles, TriangleAlert } from 'lucide-react'
import { Segmented } from '@/components/ui/Segmented'
import { CategoryOptions } from '@/features/categories/CategoryOptions'
import type { Category } from '@/features/categories/api'
import type { Account } from '@/features/accounts/api'
import { rulePattern, type ReviewRow } from '@/features/import/api'

const LOW_CONFIDENCE = 0.7
const INPUT = 'h-11 w-full rounded-lg border border-line bg-surface-2 px-2.5 text-fg outline-none focus:border-brand'

interface Props {
  row: ReviewRow
  categories: Category[]
  accounts: Account[]
  onChange: (id: string, patch: Partial<ReviewRow>) => void
}

export const ReviewCard = memo(function ReviewCard({ row, categories, accounts, onChange }: Props) {
  const set = (patch: Partial<ReviewRow>) => onChange(row.id, patch)
  const low = row.confidence < LOW_CONFIDENCE
  const changedCategory = row.category_id !== row.suggested_category_id && !!row.category_id
  const pattern = rulePattern(row)

  return (
    <li
      className={`rounded-2xl border p-3 transition ${
        !row.selected ? 'border-line bg-surface opacity-60' : low ? 'border-warn/60 bg-warn/5' : 'border-line bg-surface'
      }`}
    >
      <div className="mb-2 flex items-center gap-2">
        <button
          type="button"
          role="checkbox"
          aria-checked={row.selected}
          aria-label={row.selected ? 'Exclude this transaction' : 'Include this transaction'}
          onClick={() => set({ selected: !row.selected })}
          className={`flex size-7 shrink-0 items-center justify-center rounded-lg border-2 ${
            row.selected ? 'border-brand bg-brand text-white' : 'border-line'
          }`}
        >
          {row.selected && <Check className="size-4" strokeWidth={3} aria-hidden />}
        </button>
        <div className="flex flex-1 flex-wrap gap-1.5">
          {low && (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium">
              <TriangleAlert className="size-3.5 text-warn" aria-hidden /> Check this one ({Math.round(row.confidence * 100)}%)
            </span>
          )}
          {row.duplicate_of && (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium">
              <Copy className="size-3.5 text-bad" aria-hidden /> Possible duplicate
            </span>
          )}
          {row.rule_applied && (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium">
              <Sparkles className="size-3.5 text-brand" aria-hidden /> Your rule
            </span>
          )}
        </div>
      </div>

      {row.duplicate_of && (
        <p className="mb-2 text-xs text-muted">
          Matches “{row.duplicate_of.description}” on {row.duplicate_of.date}. Left unticked — tick it if it's a separate transaction.
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <input
          type="date"
          aria-label="Date"
          className={INPUT}
          value={row.date}
          onChange={(e) => e.target.value && set({ date: e.target.value })}
        />
        <input
          inputMode="decimal"
          aria-label="Amount"
          className={`${INPUT} text-right font-semibold tabular-nums ${row.type === 'income' ? 'text-income' : ''}`}
          value={row.amount}
          onChange={(e) => set({ amount: e.target.value.replace(/[^\d.]/g, '') })}
        />
      </div>

      <div className="mt-2">
        <Segmented
          label="Type"
          value={row.type}
          onChange={(type) => type !== row.type && set({ type, category_id: null, suggested_category_id: null })}
          options={[
            { value: 'expense', label: 'Expense', activeClass: 'bg-expense text-white shadow' },
            { value: 'income', label: 'Income', activeClass: 'bg-income text-white shadow' },
          ]}
        />
      </div>

      <input
        aria-label="Description"
        className={`${INPUT} mt-2`}
        value={row.merchant ?? row.description}
        onChange={(e) => (row.merchant !== null ? set({ merchant: e.target.value }) : set({ description: e.target.value }))}
      />
      {row.merchant && row.description && row.description !== row.merchant && (
        <p className="mt-1 truncate px-1 text-xs text-muted">{row.description}</p>
      )}

      <div className="mt-2 grid grid-cols-2 gap-2">
        <select
          aria-label="Category"
          className={`${INPUT} appearance-none ${row.category_id ? '' : 'text-warn'}`}
          value={row.category_id ?? ''}
          onChange={(e) => set({ category_id: e.target.value || null })}
        >
          <option value="">Uncategorised</option>
          <CategoryOptions categories={categories} types={[row.type]} />
        </select>
        <select
          aria-label="Account"
          className={`${INPUT} appearance-none`}
          value={row.account_id}
          onChange={(e) => set({ account_id: e.target.value })}
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({a.currency})
            </option>
          ))}
        </select>
      </div>

      {changedCategory && pattern.length >= 2 && (
        <label className="mt-2 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-[var(--app-brand)]"
            checked={row.remember}
            onChange={(e) => set({ remember: e.target.checked })}
          />
          <span>
            Always use this category for “<span className="font-medium">{pattern}</span>”
          </span>
        </label>
      )}
    </li>
  )
})
