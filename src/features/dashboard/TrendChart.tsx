import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { TrendingUp } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { useCssVar } from '@/hooks/useCssVar'
import { formatMoney, type Currency } from '@/lib/money'
import { periodAxisLabel, periodLabel } from '@/lib/dates'
import type { PeriodRow } from '@/features/plan/compute'

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

interface Point {
  key: string
  label: string
  fullLabel: string
  income: number
  expense: number
}

/** Income vs expense per budget period: paired bars, one axis, legend + hover tooltip + table view. */
export function TrendChart({ rows, currency, startDay }: { rows: PeriodRow[]; currency: Currency; startDay: number }) {
  const [asTable, setAsTable] = useState(false)
  const incomeColor = useCssVar('--app-series-1')
  const expenseColor = useCssVar('--app-series-2')
  const grid = useCssVar('--app-line')
  const muted = useCssVar('--app-muted')
  const surface2 = useCssVar('--app-surface-2')

  const data: Point[] = rows.slice(-12).map((r) => ({
    key: r.range.from,
    label: periodAxisLabel(r.range, startDay),
    fullLabel: periodLabel(r.range, startDay),
    income: r.income / 100,
    expense: r.spent / 100,
  }))
  const hasData = data.some((d) => d.income || d.expense)
  const money = (v: number) => formatMoney(v, currency)

  return (
    <Card title={`Income vs expense · last ${data.length} months`}>
      {!hasData ? (
        <EmptyState icon={TrendingUp} title="Not enough data yet" />
      ) : (
        <>
          <div className="mb-2 flex items-center gap-4 text-sm">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ backgroundColor: incomeColor }} aria-hidden /> Income
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ backgroundColor: expenseColor }} aria-hidden /> Expense
            </span>
            <button type="button" onClick={() => setAsTable((t) => !t)} className="ml-auto text-xs font-semibold text-brand">
              {asTable ? 'Show chart' : 'Show table'}
            </button>
          </div>

          {asTable ? (
            <table className="w-full text-sm tabular-nums">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th className="py-1 font-medium">Month</th>
                  <th className="py-1 text-right font-medium">Income</th>
                  <th className="py-1 text-right font-medium">Expense</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[...data].reverse().map((d) => (
                  <tr key={d.key}>
                    <td className="py-1.5">{d.fullLabel}</td>
                    <td className="py-1.5 text-right">{money(d.income)}</td>
                    <td className="py-1.5 text-right">{money(d.expense)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="h-52" role="img" aria-label="Bar chart of monthly income and expense. Use Show table for the values.">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} barGap={2} barCategoryGap="22%" margin={{ top: 4, right: 0, bottom: 0, left: -8 }}>
                  <CartesianGrid vertical={false} stroke={grid} strokeWidth={1} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: muted, fontSize: 11 }} interval={0} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={44}
                    tick={{ fill: muted, fontSize: 11 }}
                    tickFormatter={(v: number) => compact.format(v)}
                  />
                  <Tooltip
                    cursor={{ fill: surface2, opacity: 0.6 }}
                    content={({ active, payload }) => (
                      <TrendTooltip active={active} point={payload?.[0]?.payload as Point | undefined} money={money} />
                    )}
                  />
                  <Bar dataKey="income" name="Income" fill={incomeColor} radius={[4, 4, 0, 0]} maxBarSize={14} />
                  <Bar dataKey="expense" name="Expense" fill={expenseColor} radius={[4, 4, 0, 0]} maxBarSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </>
      )}
    </Card>
  )
}

function TrendTooltip({ active, point: p, money }: { active?: boolean; point?: Point; money: (v: number) => string }) {
  if (!active || !p) return null
  const net = p.income - p.expense
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-sm shadow-lg">
      <p className="mb-1 font-semibold">{p.fullLabel}</p>
      <p className="tabular-nums">Income {money(p.income)}</p>
      <p className="tabular-nums">Expense {money(p.expense)}</p>
      <p className="mt-1 border-t border-line pt-1 text-muted tabular-nums">
        Net {net >= 0 ? '+' : '−'}
        {money(Math.abs(net))}
      </p>
    </div>
  )
}

