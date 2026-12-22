import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { SelectField, TextField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { useAccounts } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { CategoryOptions } from '@/features/categories/CategoryOptions'
import { useProfile } from '@/features/settings/useProfile'
import { EMPTY_UI_FILTERS, presetRange, type DatePreset, type UiFilters } from '@/features/transactions/filters'
import type { TransactionType } from '@/features/transactions/api'

const PRESETS: { value: DatePreset; label: string }[] = [
  { value: 'this-period', label: 'This month' },
  { value: 'last-period', label: 'Last month' },
  { value: 'last-3', label: 'Last 3 months' },
  { value: 'this-year', label: 'This year' },
]

interface Props {
  open: boolean
  value: UiFilters
  onApply: (f: UiFilters) => void
  onClose: () => void
}

export function FilterSheet({ open, value, onApply, onClose }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title="Filters">
      {open && <FilterForm initial={value} onApply={(f) => (onApply(f), onClose())} />}
    </Sheet>
  )
}

function FilterForm({ initial, onApply }: { initial: UiFilters; onApply: (f: UiFilters) => void }) {
  const [f, setF] = useState(initial)
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: profile } = useProfile()
  const startDay = profile?.month_start_day ?? 1

  const set = (patch: Partial<UiFilters>) => setF((prev) => ({ ...prev, ...patch }))
  const activePreset = PRESETS.find((p) => {
    const r = presetRange(p.value, startDay)
    return r.from === f.from && r.to === f.to
  })?.value

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-muted">Date</span>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.value}
              type="button"
              aria-pressed={activePreset === p.value}
              onClick={() => set(activePreset === p.value ? { from: undefined, to: undefined } : presetRange(p.value, startDay))}
              className={`min-h-9 rounded-full border px-3 text-sm font-medium ${
                activePreset === p.value ? 'border-brand bg-brand text-white' : 'border-line bg-surface-2'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <TextField label="From" type="date" value={f.from ?? ''} onChange={(e) => set({ from: e.target.value || undefined })} />
          <TextField label="To" type="date" value={f.to ?? ''} onChange={(e) => set({ to: e.target.value || undefined })} />
        </div>
      </div>

      <SelectField
        label="Type"
        value={f.type ?? ''}
        onChange={(e) => set({ type: (e.target.value || undefined) as TransactionType | undefined })}
      >
        <option value="">All types</option>
        <option value="expense">Expenses</option>
        <option value="income">Income</option>
        <option value="transfer">Transfers</option>
      </SelectField>

      <SelectField label="Account" value={f.accountId ?? ''} onChange={(e) => set({ accountId: e.target.value || undefined })}>
        <option value="">All accounts</option>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name} ({a.currency}){a.archived ? ' — archived' : ''}
          </option>
        ))}
      </SelectField>

      <SelectField
        label="Category"
        value={f.categoryId ?? ''}
        onChange={(e) => set({ categoryId: e.target.value || undefined })}
        hint="Choosing a category includes its sub-categories."
      >
        <option value="">All categories</option>
        <option value="none">Uncategorised</option>
        <CategoryOptions categories={categories} />
      </SelectField>

      <div className="grid grid-cols-2 gap-3">
        <TextField
          label="Min amount"
          inputMode="decimal"
          value={f.minAmount ?? ''}
          onChange={(e) => set({ minAmount: e.target.value.replace(/[^\d.]/g, '') || undefined })}
        />
        <TextField
          label="Max amount"
          inputMode="decimal"
          value={f.maxAmount ?? ''}
          onChange={(e) => set({ maxAmount: e.target.value.replace(/[^\d.]/g, '') || undefined })}
        />
      </div>

      <div className="flex gap-3">
        <Button variant="secondary" onClick={() => onApply({ ...EMPTY_UI_FILTERS, search: f.search })}>
          Reset
        </Button>
        <Button block onClick={() => onApply(f)}>
          Show results
        </Button>
      </div>
    </div>
  )
}
