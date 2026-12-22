import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { SelectField, TextField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { centsToAmount, fromCents, toCents, type Currency } from '@/lib/money'
import { buildTree, useCategories } from '@/features/categories/api'
import {
  useDeleteCategoryBudget,
  useSaveCategoryBudget,
  type CategoryBudget,
} from '@/features/budgets/api'

export type LimitSheetState = { mode: 'new' } | { mode: 'edit'; budget: CategoryBudget } | null

export function CategoryLimitSheet({
  state,
  currency,
  taken,
  onClose,
}: {
  state: LimitSheetState
  currency: Currency
  /** category ids that already have a limit */
  taken: Set<string>
  onClose: () => void
}) {
  return (
    <Sheet open={state !== null} onClose={onClose} title={state?.mode === 'edit' ? 'Edit limit' : 'New category limit'}>
      {state && (
        <LimitForm budget={state.mode === 'edit' ? state.budget : null} currency={currency} taken={taken} onDone={onClose} />
      )}
    </Sheet>
  )
}

function LimitForm({
  budget,
  currency,
  taken,
  onDone,
}: {
  budget: CategoryBudget | null
  currency: Currency
  taken: Set<string>
  onDone: () => void
}) {
  const { data: categories = [] } = useCategories()
  const save = useSaveCategoryBudget()
  const remove = useDeleteCategoryBudget()
  const options = buildTree(categories, 'expense').filter((c) => c.id === budget?.category_id || !taken.has(c.id))

  const [categoryId, setCategoryId] = useState(budget?.category_id ?? options[0]?.id ?? '')
  const [amount, setAmount] = useState(budget ? fromCents(toCents(budget.amount_limit)) : '')

  let cents: number | null = null
  try {
    cents = amount ? toCents(amount) : null
  } catch {
    cents = null
  }
  const valid = !!categoryId && cents !== null && cents > 0

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!valid || cents === null) return
    save.mutate({ id: budget?.id, category_id: categoryId, amount_limit: centsToAmount(cents), currency }, { onSuccess: onDone })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <p className="text-sm text-muted">
        An optional cap for one category inside your monthly budget. Sub-category spending counts toward its parent.
      </p>
      <SelectField label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} disabled={!!budget}>
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </SelectField>
      <TextField
        label={`Monthly limit (${currency})`}
        inputMode="decimal"
        placeholder="0.00"
        value={amount}
        autoFocus
        onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
      />
      {(save.error || remove.error) && <Alert tone="error">{(save.error ?? remove.error)?.message}</Alert>}
      <div className="flex gap-3">
        {budget && (
          <Button
            variant="danger"
            aria-label="Remove limit"
            loading={remove.isPending}
            onClick={() => confirm('Remove this limit?') && remove.mutate(budget.id, { onSuccess: onDone })}
          >
            <Trash2 className="size-5" aria-hidden />
          </Button>
        )}
        <Button type="submit" block disabled={!valid} loading={save.isPending}>
          Save limit
        </Button>
      </div>
    </form>
  )
}
