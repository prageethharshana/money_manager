import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Sparkles, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useUser } from '@/features/auth/useAuth'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/Field'
import { categoryLabel, useCategories, useCategoryMap } from '@/features/categories/api'
import { CategoryOptions } from '@/features/categories/CategoryOptions'

function useRules() {
  const user = useUser()
  return useQuery({
    queryKey: ['merchant-rules', user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('merchant_rules').select('*').order('pattern')
      if (error) throw error
      return data
    },
  })
}

function useRuleMutations() {
  const qc = useQueryClient()
  const done = () => qc.invalidateQueries({ queryKey: ['merchant-rules'] })
  return {
    save: useMutation({
      mutationFn: async (r: { id?: string; pattern: string; category_id: string; match_type?: string }) => {
        const { id, ...input } = r
        const q = id ? supabase.from('merchant_rules').update(input).eq('id', id) : supabase.from('merchant_rules').insert(input)
        const { error } = await q
        if (error) throw new Error(error.code === '23505' ? 'A rule for this text already exists.' : error.message)
      },
      onSuccess: done,
    }),
    remove: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await supabase.from('merchant_rules').delete().eq('id', id)
        if (error) throw new Error(error.message)
      },
      onSuccess: done,
    }),
  }
}

export function RulesPage() {
  const rules = useRules()
  const { data: categories = [] } = useCategories()
  const categoryMap = useCategoryMap()
  const { save, remove } = useRuleMutations()
  const [pattern, setPattern] = useState('')
  const [categoryId, setCategoryId] = useState('')

  return (
    <>
      <PageHeader title="Merchant rules" back={{ to: '/settings', label: 'Settings' }} />
      <p className="mb-4 text-sm text-muted">
        When an imported transaction's merchant or description contains this text, it gets this category — your rules beat
        the AI's guess. Rules are added when you tick “Always use this category” while reviewing an import.
      </p>

      {(rules.error || save.error || remove.error) && (
        <div className="mb-3">
          <Alert tone="error">{(rules.error ?? save.error ?? remove.error)?.message}</Alert>
        </div>
      )}

      <form
        className="mb-4 flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (pattern.trim().length < 2 || !categoryId) return
          save.mutate({ pattern, category_id: categoryId }, { onSuccess: () => setPattern('') })
        }}
      >
        <TextField label="When text contains" placeholder="e.g. keells" value={pattern} maxLength={60} onChange={(e) => setPattern(e.target.value)} />
        <select
          aria-label="Category"
          className="h-12 rounded-xl border border-line bg-surface-2 px-3 text-fg"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
        >
          <option value="">Choose category…</option>
          <CategoryOptions categories={categories} />
        </select>
        <Button type="submit" loading={save.isPending} disabled={pattern.trim().length < 2 || !categoryId}>
          Add rule
        </Button>
      </form>

      {rules.isPending ? (
        <div className="h-40 animate-pulse rounded-2xl bg-surface" />
      ) : !rules.data?.length ? (
        <EmptyState icon={Sparkles} title="No rules yet" />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {rules.data.map((r) => (
            <li key={r.id} className="flex items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">“{r.pattern}”</span>
                <select
                  aria-label={`Category for ${r.pattern}`}
                  className="mt-1 h-9 w-full max-w-full rounded-lg border border-line bg-surface-2 px-2 text-sm text-fg"
                  value={r.category_id}
                  onChange={(e) => save.mutate({ id: r.id, pattern: r.pattern, category_id: e.target.value })}
                >
                  {!categoryMap.has(r.category_id) && <option value={r.category_id}>{categoryLabel(categoryMap, r.category_id)}</option>}
                  <CategoryOptions categories={categories} />
                </select>
              </span>
              <button
                type="button"
                aria-label={`Delete rule ${r.pattern}`}
                onClick={() => confirm(`Delete the rule for “${r.pattern}”?`) && remove.mutate(r.id)}
                className="flex size-10 items-center justify-center rounded-lg text-expense"
              >
                <Trash2 className="size-5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
