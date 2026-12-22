import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { TextField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { Segmented } from '@/components/ui/Segmented'
import { centsToAmount, formatMoney, fromCents, toCents, type Currency } from '@/lib/money'
import { todayISO } from '@/lib/dates'
import { useDeleteAllocation, useSaveAllocation, type Allocation, type Investment } from '@/features/investments/api'

export type AllocationSheetState = { mode: 'new' } | { mode: 'edit'; allocation: Allocation } | null

interface Props {
  state: AllocationSheetState
  investment: Investment
  currency: Currency
  /** investment money planned but not yet put into any holding (cents) */
  unallocated: number
  onClose: () => void
}

export function AllocationSheet({ state, investment, currency, unallocated, onClose }: Props) {
  return (
    <Sheet open={state !== null} onClose={onClose} title={state?.mode === 'edit' ? 'Edit entry' : `Add to ${investment.name}`}>
      {state && (
        <AllocationForm
          allocation={state.mode === 'edit' ? state.allocation : null}
          investment={investment}
          currency={currency}
          unallocated={unallocated}
          onDone={onClose}
        />
      )}
    </Sheet>
  )
}

function AllocationForm({
  allocation,
  investment,
  currency,
  unallocated,
  onDone,
}: {
  allocation: Allocation | null
  investment: Investment
  currency: Currency
  unallocated: number
  onDone: () => void
}) {
  const save = useSaveAllocation()
  const remove = useDeleteAllocation()
  const existingCents = allocation ? toCents(allocation.amount) : 0
  const [direction, setDirection] = useState<'in' | 'out'>(existingCents < 0 ? 'out' : 'in')
  const [amount, setAmount] = useState(allocation ? fromCents(Math.abs(existingCents)) : '')
  const [date, setDate] = useState(allocation?.date ?? todayISO())
  const [note, setNote] = useState(allocation?.note ?? '')

  let cents: number | null = null
  try {
    cents = amount ? toCents(amount) : null
  } catch {
    cents = null
  }
  const valid = cents !== null && cents > 0
  // what's available, ignoring this entry's own previous amount when editing
  const available = unallocated + existingCents

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!valid || cents === null) return
    save.mutate(
      {
        id: allocation?.id,
        investment_id: investment.id,
        date,
        amount: centsToAmount(direction === 'in' ? cents : -cents),
        note: note.trim() || null,
      },
      { onSuccess: onDone },
    )
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <Segmented
        label="Direction"
        value={direction}
        onChange={setDirection}
        options={[
          { value: 'in', label: 'Invest money' },
          { value: 'out', label: 'Withdraw' },
        ]}
      />
      <TextField
        label={`Amount (${currency})`}
        inputMode="decimal"
        placeholder="0.00"
        autoFocus={!allocation}
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
        hint={
          direction === 'in'
            ? `Not yet allocated from your monthly plans: ${formatMoney(fromCents(available), currency)}`
            : 'Withdrawn money goes back to the unallocated investment pool.'
        }
      />
      {direction === 'in' && valid && cents! > available && (
        <Alert tone="info">This is more than the unallocated amount. That's fine if you invested extra; the pool will show a negative balance.</Alert>
      )}
      <TextField label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value || todayISO())} />
      <TextField label="Note" placeholder="Optional, e.g. units bought" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
      {(save.error || remove.error) && <Alert tone="error">{(save.error ?? remove.error)?.message}</Alert>}
      <div className="flex gap-3">
        {allocation && (
          <Button
            variant="danger"
            aria-label="Delete entry"
            loading={remove.isPending}
            onClick={() => confirm('Delete this entry?') && remove.mutate(allocation.id, { onSuccess: onDone })}
          >
            <Trash2 className="size-5" aria-hidden />
          </Button>
        )}
        <Button type="submit" block disabled={!valid} loading={save.isPending}>
          Save
        </Button>
      </div>
    </form>
  )
}
