import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { SelectField, TextField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { Toggle } from '@/components/ui/Toggle'
import { ColorPicker } from '@/components/ui/ColorPicker'
import { Segmented } from '@/components/ui/Segmented'
import { IconBadge } from '@/components/ui/IconBadge'
import { ICON_NAMES, ICONS } from '@/features/categories/icons'
import {
  useCategories,
  useDeleteCategory,
  useSaveCategory,
  type Category,
  type CategoryType,
} from '@/features/categories/api'

export type CategorySheetState =
  | { mode: 'new'; type: CategoryType; parentId?: string }
  | { mode: 'edit'; category: Category }
  | null

export function CategorySheet({ state, onClose }: { state: CategorySheetState; onClose: () => void }) {
  return (
    <Sheet open={state !== null} onClose={onClose} title={state?.mode === 'edit' ? 'Edit category' : 'New category'}>
      {state && <CategoryForm state={state} onDone={onClose} />}
    </Sheet>
  )
}

function CategoryForm({ state, onDone }: { state: NonNullable<CategorySheetState>; onDone: () => void }) {
  const existing = state.mode === 'edit' ? state.category : null
  const { data: categories = [] } = useCategories()
  const save = useSaveCategory()
  const remove = useDeleteCategory()

  const [name, setName] = useState(existing?.name ?? '')
  const [type, setType] = useState<CategoryType>(existing?.type ?? (state.mode === 'new' ? state.type : 'expense'))
  const [parentId, setParentId] = useState(existing?.parent_id ?? (state.mode === 'new' ? (state.parentId ?? '') : ''))
  const [icon, setIcon] = useState(existing?.icon ?? 'tag')
  const [color, setColor] = useState(existing?.color ?? '#3b82f6')
  const [archived, setArchived] = useState(existing?.archived ?? false)
  const [touched, setTouched] = useState(false)

  const hasChildren = !!existing && categories.some((c) => c.parent_id === existing.id)
  const parentOptions = categories.filter((c) => c.type === type && !c.parent_id && c.id !== existing?.id && !c.archived)
  const nameError = !name.trim() ? 'Give the category a name' : undefined

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (nameError) return
    const siblings = categories.filter((c) => c.type === type && (c.parent_id ?? '') === parentId)
    save.mutate(
      {
        id: existing?.id,
        name: name.trim(),
        type,
        parent_id: parentId || null,
        icon,
        color,
        archived,
        // new categories go to the end of their list
        ...(existing ? {} : { sort_order: Math.max(0, ...siblings.map((s) => s.sort_order)) + 10 }),
      },
      { onSuccess: onDone },
    )
  }

  function onDelete() {
    if (!existing) return
    const msg = hasChildren
      ? `Delete "${existing.name}"? Its sub-categories become top-level categories and its transactions become Uncategorised. Tip: archiving keeps history intact.`
      : `Delete "${existing.name}"? Its transactions become Uncategorised. Tip: archiving keeps history intact.`
    if (!confirm(msg)) return
    remove.mutate(existing.id, { onSuccess: onDone })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex items-center gap-3">
        <IconBadge icon={icon} color={color} size="lg" />
        <div className="flex-1">
          <TextField
            label="Name"
            value={name}
            maxLength={60}
            autoFocus={!existing}
            onChange={(e) => setName(e.target.value)}
            error={touched ? nameError : undefined}
          />
        </div>
      </div>

      {!existing && (
        <Segmented
          label="Type"
          value={type}
          onChange={(t) => {
            setType(t)
            setParentId('')
          }}
          options={[
            { value: 'expense', label: 'Expense' },
            { value: 'income', label: 'Income' },
          ]}
        />
      )}

      <SelectField
        label="Parent category"
        value={parentId}
        onChange={(e) => setParentId(e.target.value)}
        disabled={hasChildren}
        hint={hasChildren ? 'This category has sub-categories, so it must stay top-level.' : 'Optional — makes this a sub-category.'}
      >
        <option value="">None (top-level)</option>
        {parentOptions.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </SelectField>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-muted">Icon</span>
        <div className="grid max-h-44 grid-cols-8 gap-1.5 overflow-y-auto rounded-xl bg-surface-2 p-2" role="radiogroup" aria-label="Icon">
          {ICON_NAMES.map((n) => {
            const Icon = ICONS[n]
            const active = n === icon
            return (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={n}
                onClick={() => setIcon(n)}
                className={`flex aspect-square items-center justify-center rounded-lg ${active ? 'bg-brand text-white' : 'text-muted'}`}
              >
                <Icon className="size-5" aria-hidden />
              </button>
            )
          })}
        </div>
      </div>

      <ColorPicker value={color} onChange={setColor} />

      {existing && (
        <Toggle label="Archived" hint="Hidden when adding transactions; past ones keep it." checked={archived} onChange={setArchived} />
      )}

      {(save.error || remove.error) && <Alert tone="error">{(save.error ?? remove.error)?.message}</Alert>}

      <div className="flex gap-3">
        {existing && (
          <Button variant="danger" onClick={onDelete} loading={remove.isPending} aria-label="Delete category">
            <Trash2 className="size-5" aria-hidden />
          </Button>
        )}
        <Button type="submit" block loading={save.isPending}>
          {existing ? 'Save changes' : 'Add category'}
        </Button>
      </div>
    </form>
  )
}
