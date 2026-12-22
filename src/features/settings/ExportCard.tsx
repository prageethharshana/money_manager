import { useState } from 'react'
import { Download } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Card } from '@/components/ui/Card'
import { SelectField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { saveFile, toCsv } from '@/lib/csv'
import { fromCents, toCents } from '@/lib/money'
import { todayISO, toISODate } from '@/lib/dates'
import { useAccountMap } from '@/features/accounts/api'
import { useCategoryMap } from '@/features/categories/api'
import { usePlanTimeline } from '@/features/plan/api'
import type { Transaction } from '@/features/transactions/api'

type Range = 'all' | 'year' | '12m' | '3m'

function rangeStart(r: Range): string | null {
  const now = new Date()
  if (r === 'all') return null
  if (r === 'year') return `${now.getFullYear()}-01-01`
  return toISODate(new Date(now.getFullYear(), now.getMonth() - (r === '12m' ? 12 : 3), now.getDate()))
}

async function fetchAllTransactions(from: string | null): Promise<Transaction[]> {
  const out: Transaction[] = []
  const PAGE = 1000
  for (let page = 0; ; page++) {
    let q = supabase
      .from('transactions')
      .select('*')
      .order('date')
      .order('created_at')
      .range(page * PAGE, page * PAGE + PAGE - 1)
    if (from) q = q.gte('date', from)
    const { data, error } = await q
    if (error) throw new Error(error.message)
    out.push(...data)
    if (data.length < PAGE) return out
  }
}

export function ExportCard() {
  const accounts = useAccountMap()
  const categories = useCategoryMap()
  const { rows: planRows, currency } = usePlanTimeline()
  const [range, setRange] = useState<Range>('all')
  const [busy, setBusy] = useState<'tx' | 'plan' | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function exportTransactions() {
    setBusy('tx')
    setError(null)
    try {
      const txs = await fetchAllTransactions(rangeStart(range))
      const catName = (id: string | null) => (id ? (categories.get(id)?.name ?? '') : '')
      const parentName = (id: string | null) => {
        const c = id ? categories.get(id) : undefined
        return c?.parent_id ? (categories.get(c.parent_id)?.name ?? '') : (c?.name ?? '')
      }
      const csv = toCsv(
        ['date', 'type', 'amount', 'currency', 'account', 'to_account', 'to_amount', 'category', 'parent_category', 'merchant', 'description', 'note', 'source', 'id'],
        txs.map((t) => {
          const acc = accounts.get(t.account_id)
          return [
            t.date,
            t.type,
            fromCents(toCents(t.amount)),
            acc?.currency ?? '',
            acc?.name ?? '',
            t.to_account_id ? (accounts.get(t.to_account_id)?.name ?? '') : '',
            t.to_amount != null ? fromCents(toCents(t.to_amount)) : '',
            catName(t.category_id),
            parentName(t.category_id),
            t.merchant,
            t.description,
            t.note,
            t.source,
            t.id,
          ]
        }),
      )
      await saveFile(`money-manager-transactions-${todayISO()}.csv`, csv)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  async function exportPlan() {
    if (!planRows) return
    setBusy('plan')
    try {
      const m = (c: number) => fromCents(c)
      const csv = toCsv(
        ['period_start', 'period_end', 'currency', 'income', 'investment', 'epf_etf', 'monthly_budget', 'moved_to_investment', 'moved_to_epf_etf', 'moved_to_budget', 'carried_in', 'spent', 'carried_out'],
        planRows.map((r) => [
          r.range.from,
          r.range.to,
          currency,
          m(r.income),
          m(r.investment),
          m(r.epfEtf),
          m(r.budget),
          m(r.moves.investment),
          m(r.moves.epfEtf),
          m(r.moves.budget),
          m(r.carryIn),
          m(r.spent),
          m(r.left),
        ]),
      )
      await saveFile(`money-manager-monthly-plan-${todayISO()}.csv`, csv)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card title="Export data">
      <div className="flex flex-col gap-3">
        <SelectField label="Period" value={range} onChange={(e) => setRange(e.target.value as Range)}>
          <option value="all">All time</option>
          <option value="year">This year</option>
          <option value="12m">Last 12 months</option>
          <option value="3m">Last 3 months</option>
        </SelectField>
        {error && <Alert tone="error">{error}</Alert>}
        <Button variant="secondary" loading={busy === 'tx'} onClick={exportTransactions}>
          <Download className="size-4" aria-hidden /> Transactions (CSV)
        </Button>
        <Button variant="secondary" loading={busy === 'plan'} disabled={!planRows} onClick={exportPlan}>
          <Download className="size-4" aria-hidden /> Monthly plan & savings (CSV)
        </Button>
      </div>
    </Card>
  )
}
