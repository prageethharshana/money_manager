import { buildTree, type Category, type CategoryType } from '@/features/categories/api'

/** <option>s for a native <select>, grouped by type, sub-categories indented. */
export function CategoryOptions({ categories, types = ['expense', 'income'] }: { categories: Category[]; types?: CategoryType[] }) {
  return (
    <>
      {types.map((type) => (
        <optgroup key={type} label={type === 'expense' ? 'Expense' : 'Income'}>
          {buildTree(categories, type).flatMap((p) => [
            <option key={p.id} value={p.id}>
              {p.name}
            </option>,
            ...p.children.map((c) => (
              <option key={c.id} value={c.id}>
                {'\u2003'}
                {c.name}
              </option>
            )),
          ])}
        </optgroup>
      ))}
    </>
  )
}
