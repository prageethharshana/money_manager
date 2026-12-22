import { useState } from 'react'
import { Tag, Trash2 } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { CategoryPicker } from '@/features/categories/CategoryPicker'
import { useDeleteTransactions, useRecategorise, type Transaction } from '@/features/transactions/api'

/** Bar shown above the bottom nav while selecting transactions. */
export function BulkActions({ selected, onDone }: { selected: Transaction[]; onDone: () => void }) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const remove = useDeleteTransactions()

  const types = new Set(selected.map((t) => t.type))
  const singleType = types.size === 1 ? [...types][0] : null
  const canRecategorise = singleType === 'income' || singleType === 'expense'

  function onDelete() {
    if (!confirm(`Delete ${selected.length} transaction${selected.length === 1 ? '' : 's'}? This cannot be undone.`)) return
    remove.mutate(
      selected.map((t) => t.id),
      { onSuccess: onDone },
    )
  }

  return (
    <>
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 px-4 pb-3">
        <div className="mx-auto flex max-w-lg items-center gap-2 rounded-2xl border border-line bg-surface p-2 shadow-xl">
          <span className="flex-1 pl-2 text-sm font-semibold">{selected.length} selected</span>
          <Button
            variant="secondary"
            className="min-h-10 px-3 text-sm"
            disabled={!canRecategorise}
            onClick={() => setPickerOpen(true)}
            title={canRecategorise ? undefined : 'Select only expenses or only income'}
          >
            <Tag className="size-4" aria-hidden /> Category
          </Button>
          <Button
            variant="danger"
            className="min-h-10 px-3 text-sm"
            disabled={selected.length === 0}
            loading={remove.isPending}
            onClick={onDelete}
          >
            <Trash2 className="size-4" aria-hidden /> Delete
          </Button>
        </div>
        {selected.length > 0 && !canRecategorise && (
          <p className="mx-auto mt-1 max-w-lg text-center text-xs text-muted">
            To change category, select only expenses or only income.
          </p>
        )}
      </div>

      {canRecategorise && (
        <RecategoriseSheet
          open={pickerOpen}
          type={singleType}
          ids={selected.map((t) => t.id)}
          onClose={() => setPickerOpen(false)}
          onDone={() => {
            setPickerOpen(false)
            onDone()
          }}
        />
      )}
    </>
  )
}

function RecategoriseSheet({
  open,
  type,
  ids,
  onClose,
  onDone,
}: {
  open: boolean
  type: 'income' | 'expense'
  ids: string[]
  onClose: () => void
  onDone: () => void
}) {
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const recategorise = useRecategorise()

  return (
    <Sheet open={open} onClose={onClose} title={`Change category (${ids.length})`}>
      <div className="flex flex-col gap-4">
        <CategoryPicker type={type} value={categoryId} onChange={setCategoryId} />
        {recategorise.error && <Alert tone="error">{recategorise.error.message}</Alert>}
        <div className="flex gap-3">
          <Button
            variant="secondary"
            loading={recategorise.isPending && categoryId === null}
            onClick={() => recategorise.mutate({ ids, categoryId: null }, { onSuccess: onDone })}
          >
            Uncategorise
          </Button>
          <Button
            block
            disabled={!categoryId}
            loading={recategorise.isPending && categoryId !== null}
            onClick={() => recategorise.mutate({ ids, categoryId }, { onSuccess: onDone })}
          >
            Apply
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
