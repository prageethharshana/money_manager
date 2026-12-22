import { useState, type FormEvent } from 'react'
import { ArrowDownUp, Trash2 } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { SelectField, TextField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { centsToAmount, formatMoney, fromCents, toCents, type Currency } from '@/lib/money'
import { parseISODate, periodRange, todayISO } from '@/lib/dates'
import { useDeleteMove, usePlanTimeline, useSaveMove } from '@/features/plan/api'
import { rowFor, totals, type Bucket, type BucketMove } from '@/features/plan/compute'
import { useInvestmentOverview } from '@/features/investments/api'

export const BUCKET_LABEL: Record<Bucket, string> = {
  investment: 'Investment',
  epf_etf: 'EPF / ETF',
  budget: 'Monthly budget',
}
const BUCKETS = Object.keys(BUCKET_LABEL) as Bucket[]

export type MoveSheetState = { mode: 'new'; from?: Bucket; to?: Bucket } | { mode: 'edit'; move: BucketMove } | null

export function MoveSheet({ state, onClose }: { state: MoveSheetState; onClose: () => void }) {
  return (
    <Sheet open={state !== null} onClose={onClose} title={state?.mode === 'edit' ? 'Edit move' : 'Move money'}>
      {state && <MoveForm state={state} onDone={onClose} />}
    </Sheet>
  )
}

function MoveForm({ state, onDone }: { state: NonNullable<MoveSheetState>; onDone: () => void }) {
  const existing = state.mode === 'edit' ? state.move : null
  const { rows, currency, startDay } = usePlanTimeline()
  const investments = useInvestmentOverview()
  const save = useSaveMove()
  const remove = useDeleteMove()

  const [from, setFrom] = useState<Bucket>(existing?.from_bucket ?? (state.mode === 'new' ? (state.from ?? 'investment') : 'investment'))
  const [to, setTo] = useState<Bucket>(existing?.to_bucket ?? (state.mode === 'new' ? (state.to ?? 'budget') : 'budget'))
  const [amount, setAmount] = useState(existing ? fromCents(toCents(existing.amount)) : '')
  const [date, setDate] = useState(existing?.date ?? todayISO())
  const [note, setNote] = useState(existing?.note ?? '')

  let cents: number | null = null
  try {
    cents = amount ? toCents(amount) : null
  } catch {
    cents = null
  }
  const valid = cents !== null && cents > 0 && from !== to

  // What is available in the "from" part (ignoring this move itself when editing).
  const own = existing && existing.from_bucket === from ? toCents(existing.amount) : 0
  const backOut = existing && existing.to_bucket === from ? -toCents(existing.amount) : 0
  const available = (() => {
    if (!rows) return null
    if (from === 'investment') return investments.data ? investments.data.unallocated + own + backOut : null
    if (from === 'epf_etf') return totals(rows).epfEtf + own + backOut
    return rowFor(rows, periodRange(parseISODate(date), startDay)).left + own + backOut
  })()
  const availableLabel =
    from === 'investment' ? 'Investment not yet allocated to holdings' : from === 'epf_etf' ? 'EPF / ETF total' : 'Left in that month’s budget'

  function changeFrom(b: Bucket) {
    if (b === to) setTo(from)
    setFrom(b)
  }
  function changeTo(b: Bucket) {
    if (b === from) setFrom(to)
    setTo(b)
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!valid || cents === null) return
    save.mutate(
      { id: existing?.id, from_bucket: from, to_bucket: to, amount: centsToAmount(cents), date, note: note.trim() || null },
      { onSuccess: onDone },
    )
  }

  const money = (c: number) => formatMoney(fromCents(c), currency as Currency)

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <SelectField label="From" value={from} onChange={(e) => changeFrom(e.target.value as Bucket)}>
            {BUCKETS.map((b) => (
              <option key={b} value={b}>
                {BUCKET_LABEL[b]}
              </option>
            ))}
          </SelectField>
        </div>
        <button
          type="button"
          aria-label="Swap from and to"
          onClick={() => {
            setFrom(to)
            setTo(from)
          }}
          className="mb-0.5 flex size-11 items-center justify-center rounded-xl border border-line bg-surface-2 text-muted"
        >
          <ArrowDownUp className="size-5" aria-hidden />
        </button>
        <div className="flex-1">
          <SelectField label="To" value={to} onChange={(e) => changeTo(e.target.value as Bucket)}>
            {BUCKETS.map((b) => (
              <option key={b} value={b}>
                {BUCKET_LABEL[b]}
              </option>
            ))}
          </SelectField>
        </div>
      </div>

      <TextField
        label={`Amount (${currency})`}
        inputMode="decimal"
        placeholder="0.00"
        autoFocus={!existing}
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
        hint={available != null ? `${availableLabel}: ${money(available)}` : undefined}
      />
      {valid && available != null && cents! > available && (
        <Alert tone="info">That's more than is available in {BUCKET_LABEL[from]}; it will go negative.</Alert>
      )}
      <TextField
        label="Date"
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value || todayISO())}
        hint="The move counts in the month of this date."
      />
      <TextField label="Note" placeholder="Optional, e.g. medical bill" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />

      {(save.error || remove.error) && <Alert tone="error">{(save.error ?? remove.error)?.message}</Alert>}
      <div className="flex gap-3">
        {existing && (
          <Button
            variant="danger"
            aria-label="Delete move"
            loading={remove.isPending}
            onClick={() => confirm('Delete this move?') && remove.mutate(existing, { onSuccess: onDone })}
          >
            <Trash2 className="size-5" aria-hidden />
          </Button>
        )}
        <Button type="submit" block disabled={!valid} loading={save.isPending}>
          {existing ? 'Save changes' : `Move to ${BUCKET_LABEL[to]}`}
        </Button>
      </div>
    </form>
  )
}
