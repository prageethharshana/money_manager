import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Trash2 } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { SelectField, TextField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { Toggle } from '@/components/ui/Toggle'
import { ColorPicker } from '@/components/ui/ColorPicker'
import { centsToAmount, fromCents, toCents, type Currency } from '@/lib/money'
import {
  INVESTMENT_KINDS,
  useDeleteInvestment,
  useSaveInvestment,
  type Investment,
} from '@/features/investments/api'

export type InvestmentSheetState = { mode: 'new' } | { mode: 'edit'; investment: Investment } | null

export function InvestmentSheet({ state, currency, onClose }: { state: InvestmentSheetState; currency: Currency; onClose: () => void }) {
  return (
    <Sheet open={state !== null} onClose={onClose} title={state?.mode === 'edit' ? 'Edit investment' : 'New investment'}>
      {state && <InvestmentForm investment={state.mode === 'edit' ? state.investment : null} currency={currency} onDone={onClose} />}
    </Sheet>
  )
}

function InvestmentForm({ investment, currency, onDone }: { investment: Investment | null; currency: Currency; onDone: () => void }) {
  const save = useSaveInvestment()
  const remove = useDeleteInvestment()
  const navigate = useNavigate()
  const [name, setName] = useState(investment?.name ?? '')
  const [kind, setKind] = useState<Investment['kind']>(investment?.kind ?? 'unit_trust')
  const [opening, setOpening] = useState(investment ? fromCents(toCents(investment.opening_amount)) : '')
  const [color, setColor] = useState(investment?.color ?? '#257de0')
  const [note, setNote] = useState(investment?.note ?? '')
  const [archived, setArchived] = useState(investment?.archived ?? false)
  const [touched, setTouched] = useState(false)

  let openingCents: number | null = 0
  try {
    openingCents = opening ? toCents(opening) : 0
    if (openingCents < 0) openingCents = null
  } catch {
    openingCents = null
  }
  const nameError = !name.trim() ? 'Give it a name, e.g. "CAL Unit Trust"' : undefined

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (nameError || openingCents === null) return
    save.mutate(
      {
        id: investment?.id,
        name: name.trim(),
        kind,
        opening_amount: centsToAmount(openingCents),
        color,
        note: note.trim() || null,
        archived,
      },
      { onSuccess: onDone },
    )
  }

  function onDelete() {
    if (!investment) return
    if (!confirm(`Delete "${investment.name}"? Its allocations are deleted; recorded returns stay as normal income.`)) return
    remove.mutate(investment.id, {
      onSuccess: () => {
        onDone()
        navigate('/investments', { replace: true })
      },
    })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <TextField
        label="Name"
        placeholder="e.g. CAL Unit Trust, NSB Fixed Deposit"
        value={name}
        maxLength={80}
        autoFocus={!investment}
        onChange={(e) => setName(e.target.value)}
        error={touched ? nameError : undefined}
      />
      <SelectField label="Type" value={kind} onChange={(e) => setKind(e.target.value as Investment['kind'])}>
        {INVESTMENT_KINDS.map((k) => (
          <option key={k.value} value={k.value}>
            {k.label}
          </option>
        ))}
      </SelectField>
      <TextField
        label={`Already invested before using the app (${currency})`}
        inputMode="decimal"
        placeholder="0.00"
        value={opening}
        onChange={(e) => setOpening(e.target.value.replace(/[^\d.,]/g, ''))}
        error={touched && openingCents === null ? 'Enter a valid amount' : undefined}
        hint="Optional. Counted in the investment total but not taken from any monthly plan."
      />
      <ColorPicker value={color} onChange={setColor} />
      <TextField label="Note" placeholder="Optional, e.g. account number, maturity date" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      {investment && <Toggle label="Archived" hint="Closed or matured; kept in history." checked={archived} onChange={setArchived} />}
      {(save.error || remove.error) && <Alert tone="error">{(save.error ?? remove.error)?.message}</Alert>}
      <div className="flex gap-3">
        {investment && (
          <Button variant="danger" onClick={onDelete} loading={remove.isPending} aria-label="Delete investment">
            <Trash2 className="size-5" aria-hidden />
          </Button>
        )}
        <Button type="submit" block loading={save.isPending}>
          {investment ? 'Save changes' : 'Add investment'}
        </Button>
      </div>
    </form>
  )
}
