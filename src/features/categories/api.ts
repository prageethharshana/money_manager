import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useUser } from '@/features/auth/useAuth'
import type { Tables, TablesInsert } from '@/types/database'

export type Category = Tables<'categories'>
export type CategoryType = Category['type']
export type CategoryInput = Pick<TablesInsert<'categories'>, 'name' | 'type' | 'icon' | 'color' | 'parent_id' | 'archived'>

export interface CategoryNode extends Category {
  children: Category[]
}

const byOrder = (a: Category, b: Category) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)

export function useCategories() {
  const user = useUser()
  return useQuery({
    queryKey: ['categories', user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('categories').select('*')
      if (error) throw error
      return data.sort(byOrder)
    },
    staleTime: 5 * 60_000,
  })
}

export function useCategoryMap() {
  const { data } = useCategories()
  return useMemo(() => new Map((data ?? []).map((c) => [c.id, c])), [data])
}

/** Parents with their children, for one type. Children of archived parents are kept under them. */
export function buildTree(categories: Category[], type: CategoryType, includeArchived = false): CategoryNode[] {
  const visible = categories.filter((c) => c.type === type && (includeArchived || !c.archived))
  const parents = visible.filter((c) => !c.parent_id)
  return parents.map((p) => ({ ...p, children: visible.filter((c) => c.parent_id === p.id) }))
}

/** A category plus all of its sub-categories (for filtering by a parent). */
export function withDescendants(categories: Category[], id: string): string[] {
  return [id, ...categories.filter((c) => c.parent_id === id).map((c) => c.id)]
}

/** "Bills & Utilities › Electricity" */
export function categoryLabel(map: Map<string, Category>, id: string | null | undefined): string {
  if (!id) return 'Uncategorised'
  const c = map.get(id)
  if (!c) return 'Uncategorised'
  const parent = c.parent_id ? map.get(c.parent_id) : undefined
  return parent ? `${parent.name} › ${c.name}` : c.name
}

export function useSaveCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: CategoryInput & { id?: string; sort_order?: number }) => {
      const query = id
        ? supabase.from('categories').update(input).eq('id', id)
        : supabase.from('categories').insert(input)
      const { data, error } = await query.select().single()
      if (error) throw friendlyCategoryError(error)
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['categories'] }),
  })
}

export function useDeleteCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('categories').delete().eq('id', id)
      if (error) throw friendlyCategoryError(error)
    },
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['categories'] }),
        qc.invalidateQueries({ queryKey: ['transactions'] }),
      ]),
  })
}

/** Writes a new order for a list of siblings (index * 10). Only changed rows are updated. */
export function useReorderCategories() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (ordered: Category[]) => {
      const changes = ordered
        .map((c, i) => ({ id: c.id, sort_order: (i + 1) * 10, old: c.sort_order }))
        .filter((c) => c.sort_order !== c.old)
      const results = await Promise.all(
        changes.map((c) => supabase.from('categories').update({ sort_order: c.sort_order }).eq('id', c.id)),
      )
      const failed = results.find((r) => r.error)
      if (failed?.error) throw new Error(failed.error.message)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['categories'] }),
  })
}

function friendlyCategoryError(error: { code?: string; message: string }) {
  if (error.code === '23505') return new Error('A category with this name already exists here.')
  return new Error(error.message.replace(/^.*?: /, ''))
}
