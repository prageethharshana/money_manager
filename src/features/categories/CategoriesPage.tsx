import { useState } from 'react'
import { ChevronDown, ChevronUp, Plus } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Segmented } from '@/components/ui/Segmented'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { IconBadge } from '@/components/ui/IconBadge'
import { Toggle } from '@/components/ui/Toggle'
import {
  buildTree,
  useCategories,
  useReorderCategories,
  type Category,
  type CategoryType,
} from '@/features/categories/api'
import { CategorySheet, type CategorySheetState } from '@/features/categories/CategoryForm'

export function CategoriesPage() {
  const { data: categories = [], isPending, error } = useCategories()
  const reorder = useReorderCategories()
  const [type, setType] = useState<CategoryType>('expense')
  const [showArchived, setShowArchived] = useState(false)
  const [sheet, setSheet] = useState<CategorySheetState>(null)

  const tree = buildTree(categories, type, showArchived)

  function move(siblings: Category[], index: number, dir: -1 | 1) {
    const target = index + dir
    if (target < 0 || target >= siblings.length) return
    const next = [...siblings]
    ;[next[index], next[target]] = [next[target], next[index]]
    reorder.mutate(next)
  }

  const row = (c: Category, siblings: Category[], index: number, child = false) => (
    <div key={c.id} className={`flex items-center gap-2 py-2 pr-1 ${child ? 'pl-12' : 'pl-3'} ${c.archived ? 'opacity-50' : ''}`}>
      <button
        type="button"
        onClick={() => setSheet({ mode: 'edit', category: c })}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
      >
        <IconBadge icon={c.icon} color={c.color} size={child ? 'sm' : 'md'} />
        <span className="truncate font-medium">{c.name}</span>
        {c.archived && <span className="rounded bg-surface-2 px-1.5 text-xs text-muted">archived</span>}
      </button>
      <div className="flex">
        <button
          type="button"
          aria-label={`Move ${c.name} up`}
          disabled={index === 0 || reorder.isPending}
          onClick={() => move(siblings, index, -1)}
          className="flex size-9 items-center justify-center rounded-lg text-muted disabled:opacity-25"
        >
          <ChevronUp className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          aria-label={`Move ${c.name} down`}
          disabled={index === siblings.length - 1 || reorder.isPending}
          onClick={() => move(siblings, index, 1)}
          className="flex size-9 items-center justify-center rounded-lg text-muted disabled:opacity-25"
        >
          <ChevronDown className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  )

  return (
    <>
      <PageHeader
        title="Categories"
        back={{ to: '/settings', label: 'Settings' }}
        action={
          <Button className="min-h-10 px-3" onClick={() => setSheet({ mode: 'new', type })}>
            <Plus className="size-5" aria-hidden /> Add
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3">
        <Segmented
          label="Category type"
          value={type}
          onChange={setType}
          options={[
            { value: 'expense', label: 'Expense' },
            { value: 'income', label: 'Income' },
          ]}
        />
        <Toggle label="Show archived" checked={showArchived} onChange={setShowArchived} />
      </div>

      {(error || reorder.error) && <Alert tone="error">{(error ?? reorder.error)?.message}</Alert>}

      {isPending ? (
        <div className="h-80 animate-pulse rounded-2xl bg-surface" />
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {tree.map((p, i) => (
            <div key={p.id}>
              {row(p, tree, i)}
              {p.children.map((c, j) => row(c, p.children, j, true))}
              {!p.archived && (
                <button
                  type="button"
                  onClick={() => setSheet({ mode: 'new', type, parentId: p.id })}
                  className="mb-1 ml-12 flex min-h-9 items-center gap-1 text-sm font-medium text-brand"
                >
                  <Plus className="size-4" aria-hidden /> Sub-category
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <CategorySheet state={sheet} onClose={() => setSheet(null)} />
    </>
  )
}
