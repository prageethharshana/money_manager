import { useState } from 'react'
import { Plus, Repeat } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { useAccountMap } from '@/features/accounts/api'
import { useRecurring, type Recurring } from '@/features/recurring/api'
import { RecurringSheet, type RecurringSheetState } from '@/features/recurring/RecurringForm'
import { RecurringRow } from '@/features/recurring/RecurringRow'
import { todayISO } from '@/lib/dates'

export function RecurringPage() {
  const { data = [], isPending, error } = useRecurring()
  const accounts = useAccountMap()
  const [sheet, setSheet] = useState<RecurringSheetState>(null)
  const today = todayISO()

  const due = data.filter((r) => r.active && !r.auto_create && r.next_due_date <= today)
  const upcoming = data.filter((r) => r.active && !due.includes(r))
  const paused = data.filter((r) => !r.active)

  const section = (title: string, items: Recurring[], showActions = false) =>
    items.length > 0 && (
      <section className="mb-5">
        <h2 className="mb-2 px-1 text-sm font-semibold text-muted">{title}</h2>
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {items.map((r) => (
            <RecurringRow key={r.id} item={r} accounts={accounts} showActions={showActions} onEdit={() => setSheet({ mode: 'edit', item: r })} />
          ))}
        </ul>
      </section>
    )

  return (
    <>
      <PageHeader
        title="Recurring"
        back={{ to: '/settings', label: 'Settings' }}
        action={
          <Button className="min-h-10 px-3" onClick={() => setSheet({ mode: 'new' })}>
            <Plus className="size-5" aria-hidden /> Add
          </Button>
        }
      />
      {error && <Alert tone="error">{error.message}</Alert>}
      {isPending ? (
        <div className="h-40 animate-pulse rounded-2xl bg-surface" />
      ) : data.length === 0 ? (
        <EmptyState icon={Repeat} title="No recurring transactions">
          Salary, rent, subscriptions, loan payments… add them once and they repeat.
        </EmptyState>
      ) : (
        <>
          {section('Due — confirm or skip', due, true)}
          {section('Upcoming', upcoming)}
          {section('Paused / ended', paused)}
        </>
      )}
      <RecurringSheet state={sheet} onClose={() => setSheet(null)} />
    </>
  )
}
