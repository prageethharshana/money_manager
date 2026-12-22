import { Link } from 'react-router'
import { IconBadge } from '@/components/ui/IconBadge'
import { buildTree, useCategories, type CategoryType } from '@/features/categories/api'

/**
 * Tap-friendly grid of top-level categories; if the chosen one has sub-categories,
 * a row of chips appears to optionally narrow it down. Tapping the selected tile clears it.
 */
export function CategoryPicker({
  type,
  value,
  onChange,
}: {
  type: CategoryType
  value: string | null
  onChange: (id: string | null) => void
}) {
  const { data: categories = [], isPending } = useCategories()
  const tree = buildTree(categories, type)
  const selected = categories.find((c) => c.id === value)
  const selectedParentId = selected?.parent_id ?? selected?.id
  const parentNode = tree.find((p) => p.id === selectedParentId)

  if (isPending) return <div className="h-40 animate-pulse rounded-xl bg-surface-2" />

  if (tree.length === 0) {
    return (
      <p className="text-sm text-muted">
        No {type} categories yet.{' '}
        <Link to="/categories" className="font-semibold text-brand">
          Add one
        </Link>
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-4 gap-2">
        {tree.map((c) => {
          const active = c.id === selectedParentId
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(active ? null : c.id)}
              className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border p-1.5 text-center transition ${
                active ? 'border-brand bg-brand/10' : 'border-transparent bg-surface-2'
              }`}
            >
              <IconBadge icon={c.icon} color={c.color} size="sm" />
              <span className="line-clamp-2 text-[11px] leading-tight font-medium">{c.name}</span>
            </button>
          )
        })}
      </div>

      {parentNode && parentNode.children.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label={`${parentNode.name} sub-categories`}>
          {[{ id: parentNode.id, name: `All ${parentNode.name}` }, ...parentNode.children].map((c) => {
            const active = value === c.id
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange(c.id)}
                className={`min-h-9 rounded-full border px-3 text-sm font-medium ${
                  active ? 'border-brand bg-brand text-white' : 'border-line bg-surface-2 text-fg'
                }`}
              >
                {c.name}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
