/** Validation + clean-up of what Gemini returned. Bad rows are fixed where possible, dropped otherwise. */

export interface CategoryRef {
  id: string
  label: string
  type: 'income' | 'expense'
}

export interface Rule {
  pattern: string
  match_type: string
  category_id: string
}

export interface ParsedRow {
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

const ISO = /^\d{4}-\d{2}-\d{2}$/
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

function cleanDate(raw: unknown, today: Date): { date: string; fixed: boolean } | null {
  if (typeof raw !== 'string') return null
  const s = raw.trim().slice(0, 10)
  if (!ISO.test(s)) return null
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  if (y < 2000) return null
  // An SMS without a year can come back in the future: move it back a year.
  const limit = new Date(today.getTime() + 3 * 86400_000)
  if (dt > limit) {
    const prev = new Date(Date.UTC(y - 1, m - 1, d))
    if (prev > limit) return null
    return { date: prev.toISOString().slice(0, 10), fixed: true }
  }
  return { date: s, fixed: false }
}

function cleanAmount(raw: unknown): string | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.replace(/[^\d.-]/g, '')) : NaN
  if (!Number.isFinite(n)) return null
  const abs = Math.abs(n)
  if (abs <= 0 || abs >= 1e11) return null
  return (Math.round(abs * 100) / 100).toFixed(2)
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export function validateRows(raw: unknown, categories: CategoryRef[], today: Date): { rows: ParsedRow[]; dropped: number } {
  const list = (raw as { transactions?: unknown })?.transactions
  if (!Array.isArray(list)) return { rows: [], dropped: 0 }
  const byLabel = new Map(categories.map((c) => [norm(c.label), c]))

  const rows: ParsedRow[] = []
  let dropped = 0
  for (const item of list.slice(0, 200)) {
    const r = item as Record<string, unknown>
    const date = cleanDate(r.date, today)
    const amount = cleanAmount(r.amount)
    const type = r.type === 'income' || r.type === 'expense' ? r.type : null
    if (!date || !amount || !type) {
      dropped++
      continue
    }
    const description = str(r.description, 300) || str(r.merchant, 120) || 'Transaction'
    const merchant = str(r.merchant, 120) || null
    const cat = typeof r.category_name === 'string' ? byLabel.get(norm(r.category_name)) : undefined
    const categoryId = cat && cat.type === type ? cat.id : null
    let confidence = typeof r.confidence === 'number' && Number.isFinite(r.confidence) ? Math.min(1, Math.max(0, r.confidence)) : 0.5
    if (date.fixed) confidence = Math.min(confidence, 0.6)
    const currency = typeof r.currency === 'string' && /^[A-Z]{3}$/.test(r.currency.trim().toUpperCase()) ? r.currency.trim().toUpperCase() : null

    rows.push({
      id: crypto.randomUUID(),
      date: date.date,
      amount,
      type,
      description,
      merchant,
      currency,
      category_id: categoryId,
      ai_category_id: categoryId,
      rule_applied: false,
      confidence,
    })
  }
  return { rows, dropped }
}

/** Learned merchant rules beat the AI's guess. Longest matching pattern wins. */
export function applyRules(rows: ParsedRow[], rules: Rule[], categories: CategoryRef[]): ParsedRow[] {
  const typeOf = new Map(categories.map((c) => [c.id, c.type]))
  const sorted = [...rules].sort((a, b) => b.pattern.length - a.pattern.length)
  return rows.map((row) => {
    const merchant = norm(row.merchant ?? '')
    const description = norm(row.description)
    const haystack = `${merchant} ${description}`
    const rule = sorted.find((rl) => {
      if (typeOf.get(rl.category_id) !== row.type) return false
      return rl.match_type === 'exact' ? merchant === rl.pattern || description === rl.pattern : haystack.includes(rl.pattern)
    })
    return rule ? { ...row, category_id: rule.category_id, rule_applied: true } : row
  })
}
