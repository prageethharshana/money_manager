import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { invalidateMoneyQueries } from '@/features/accounts/api'
import { centsToAmount, toCents } from '@/lib/money'
import { compressImage } from '@/features/import/image'

/** One extracted transaction as returned by the parse-transactions Edge Function. */
export interface ParsedTransaction {
  id: string
  date: string
  amount: string
  type: 'income' | 'expense'
  description: string
  merchant: string | null
  currency: string | null
  category_id: string | null
  ai_category_id: string | null
  rule_applied: boolean
  confidence: number
}

/** A row on the review screen. */
export interface ReviewRow extends ParsedTransaction {
  batch_id: string
  selected: boolean
  account_id: string
  /** category before the user touched it (AI guess or learned rule) */
  suggested_category_id: string | null
  remember: boolean
  duplicate_of: { date: string; description: string; amount: string } | null
}

export class ImportError extends Error {
  constructor(public code: string, message: string) {
    super(message)
  }
}

/** Upload → create batch → ask the Edge Function to read it. */
export async function uploadAndParse(file: File, userId: string): Promise<{ batchId: string; rows: ParsedTransaction[] }> {
  const blob = await compressImage(file)
  const path = `${userId}/${crypto.randomUUID()}.jpg`
  const { error: upErr } = await supabase.storage.from('imports').upload(path, blob, { contentType: 'image/jpeg', upsert: false })
  if (upErr) throw new ImportError('upload', `Upload failed: ${upErr.message}`)

  const { data: batch, error: batchErr } = await supabase
    .from('import_batches')
    .insert({ storage_path: path, status: 'uploaded' })
    .select('id')
    .single()
  if (batchErr) throw new ImportError('upload', batchErr.message)

  const { data, error } = await supabase.functions.invoke<{ transactions: ParsedTransaction[] }>('parse-transactions', {
    body: { batch_id: batch.id },
  })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null)
      throw new ImportError(body?.error?.code ?? 'ai_error', body?.error?.message ?? 'The image could not be read.')
    }
    if (error instanceof FunctionsFetchError) throw new ImportError('network', 'No connection. Check your internet and try again.')
    throw new ImportError('ai_error', error.message)
  }
  return { batchId: batch.id, rows: data?.transactions ?? [] }
}

// ---------- duplicate detection ----------

const tokens = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 1 && !/^\d+$/.test(t)),
  )

/** Jaccard similarity of word sets (numbers ignored). */
export function similarity(a: string, b: string): number {
  const x = tokens(a)
  const y = tokens(b)
  if (x.size === 0 || y.size === 0) return 0
  let inter = 0
  for (const t of x) if (y.has(t)) inter++
  return inter / (x.size + y.size - inter)
}

const label = (r: { merchant: string | null; description: string | null }) => `${r.merchant ?? ''} ${r.description ?? ''}`.trim()

/**
 * Flags rows that match an existing transaction (same date + amount + similar text)
 * or an earlier row in this same import (overlapping screenshots).
 */
export async function findDuplicates(rows: ReviewRow[]): Promise<ReviewRow[]> {
  if (rows.length === 0) return rows
  const dates = rows.map((r) => r.date).sort()
  const { data, error } = await supabase
    .from('transactions')
    .select('date, amount, merchant, description, type')
    .gte('date', dates[0])
    .lte('date', dates[dates.length - 1])
    .neq('type', 'transfer')
  if (error) throw error

  const seen: ReviewRow[] = []
  return rows.map((r) => {
    const cents = toCents(r.amount)
    const text = label(r)
    const existing = (data ?? []).find(
      (t) =>
        t.date === r.date &&
        toCents(t.amount) === cents &&
        t.type === r.type &&
        (!label(t) || !text || similarity(label(t), text) >= 0.34),
    )
    const inBatch = seen.find((s) => s.date === r.date && toCents(s.amount) === cents && s.type === r.type && similarity(label(s), text) >= 0.5)
    seen.push(r)
    const match = existing
      ? { date: existing.date, description: label(existing) || 'existing transaction', amount: String(existing.amount) }
      : inBatch
        ? { date: inBatch.date, description: `${label(inBatch)} (in this import)`, amount: inBatch.amount }
        : null
    return match ? { ...r, duplicate_of: match, selected: false } : r
  })
}

/** Pattern used when remembering "this merchant → this category". */
export function rulePattern(r: { merchant: string | null; description: string }): string {
  return (r.merchant || r.description).toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 60)
}

// ---------- save ----------

export function useSaveImport() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (rows: ReviewRow[]) => {
      const chosen = rows.filter((r) => r.selected)
      if (chosen.length === 0) return 0
      const { error } = await supabase.from('transactions').insert(
        chosen.map((r) => ({
          date: r.date,
          amount: centsToAmount(toCents(r.amount)),
          type: r.type,
          category_id: r.category_id,
          account_id: r.account_id,
          merchant: r.merchant?.trim() || null,
          description: r.description.trim() || null,
          source: 'ai_import' as const,
          import_batch_id: r.batch_id,
        })),
      )
      if (error) throw new Error(error.message)

      // Learn from corrections the user chose to remember.
      const rules = new Map<string, string>()
      for (const r of chosen) {
        const pattern = rulePattern(r)
        if (r.remember && r.category_id && pattern.length >= 2) rules.set(pattern, r.category_id)
      }
      if (rules.size) {
        const { error: ruleErr } = await supabase
          .from('merchant_rules')
          .upsert([...rules].map(([pattern, category_id]) => ({ pattern, category_id, match_type: 'contains' })), {
            onConflict: 'user_id,pattern',
          })
        if (ruleErr) throw new Error(`Transactions saved, but rules failed: ${ruleErr.message}`)
      }

      const batchIds = [...new Set(rows.map((r) => r.batch_id))]
      await supabase.from('import_batches').update({ status: 'completed' }).in('id', batchIds)
      return chosen.length
    },
    onSuccess: () =>
      Promise.all([invalidateMoneyQueries(qc), qc.invalidateQueries({ queryKey: ['merchant-rules'] })]),
  })
}
