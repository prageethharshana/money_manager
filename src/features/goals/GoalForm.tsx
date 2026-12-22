import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { SelectField, TextField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { Toggle } from '@/components/ui/Toggle'
import { ColorPicker } from '@/components/ui/ColorPicker'
import { useAccounts } from '@/features/accounts/api'
import { centsToAmount, fromCents, toCents } from '@/lib/money'
import { useDeleteGoal, useSaveGoal, type Goal } from '@/features/goals/api'

export type GoalSheetState = { mode: 'new' } | { mode: 'edit'; goal: Goal } | { mode: 'adjust'; goal: Goal } | null

export function GoalSheet({ state, onClose }: { state: GoalSheetState; onClose: () => void }) {
  const title = state?.mode === 'adjust' ? `Update “${state.goal.name}”` : state?.mode === 'edit' ? 'Edit goal' : 'New goal'
  return (
    <Sheet open={state !== null} onClose={onClose} title={title}>
      {state?.mode === 'adjust' ? (
        <AdjustForm goal={state.goal} onDone={onClose} />
      ) : (
        state && <GoalForm goal={state.mode === 'edit' ? state.goal : null} onDone={onClose} />
      )}
    </Sheet>
  )
}

const parse = (s: string, allowZero = false) => {
  try {
    const c = toCents(s || '0')
    return c > 0 || (allowZero && c === 0) ? c : null
  } catch {
    return null
  }
}

function GoalForm({ goal, onDone }: { goal: Goal | null; onDone: () => void }) {
  const { data: accounts = [] } = useAccounts()
  const save = useSaveGoal()
  const remove = useDeleteGoal()
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(goal ? fromCents(toCents(goal.target_amount)) : '')
  const [saved, setSaved] = useState(goal ? fromCents(toCents(goal.saved_amount)) : '')
  const [accountId, setAccountId] = useState(goal?.account_id ?? '')
  const [targetDate, setTargetDate] = useState(goal?.target_date ?? '')
  const [color, setColor] = useState(goal?.color ?? '#10b981')
  const [archived, setArchived] = useState(goal?.archived ?? false)
  const [touched, setTouched] = useState(false)

  const targetC = parse(target)
  const savedC = parse(saved, true)
  const errors = {
    name: !name.trim() ? 'e.g. Emergency fund, New laptop' : undefined,
    target: targetC === null ? 'Enter a target amount' : undefined,
    saved: !accountId && savedC === null ? 'Enter a valid amount' : undefined,
  }
  const valid = !Object.values(errors).some(Boolean)

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (!valid || targetC === null) return
    save.mutate(
      {
        id: goal?.id,
        name: name.trim(),
        target_amount: centsToAmount(targetC),
        saved_amount: centsToAmount(savedC ?? 0),
        account_id: accountId || null,
        target_date: targetDate || null,
        color,
        archived,
      },
      { onSuccess: onDone },
    )
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <TextField label="Goal" value={name} maxLength={80} autoFocus={!goal} onChange={(e) => setName(e.target.value)} error={touched ? errors.name : undefined} placeholder="e.g. Emergency fund" />
      <TextField label="Target amount" inputMode="decimal" placeholder="0.00" value={target} onChange={(e) => setTarget(e.target.value.replace(/[^\d.,]/g, ''))} error={touched ? errors.target : undefined} />
      <SelectField
        label="Track progress with"
        value={accountId}
        onChange={(e) => setAccountId(e.target.value)}
        hint={accountId ? "Progress = this account's balance." : 'Update the saved amount yourself.'}
      >
        <option value="">Manual amount</option>
        {accounts
          .filter((a) => !a.archived || a.id === goal?.account_id)
          .map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({a.currency}) balance
            </option>
          ))}
      </SelectField>
      {!accountId && (
        <TextField label="Saved so far" inputMode="decimal" placeholder="0.00" value={saved} onChange={(e) => setSaved(e.target.value.replace(/[^\d.,]/g, ''))} error={touched ? errors.saved : undefined} />
      )}
      <TextField label="Target date (optional)" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
      <ColorPicker value={color} onChange={setColor} />
      {goal && <Toggle label="Archived" hint="Reached or abandoned." checked={archived} onChange={setArchived} />}
      {(save.error || remove.error) && <Alert tone="error">{(save.error ?? remove.error)?.message}</Alert>}
      <div className="flex gap-3">
        {goal && (
          <Button variant="danger" aria-label="Delete goal" loading={remove.isPending} onClick={() => confirm(`Delete "${goal.name}"?`) && remove.mutate(goal.id, { onSuccess: onDone })}>
            <Trash2 className="size-5" aria-hidden />
          </Button>
        )}
        <Button type="submit" block loading={save.isPending}>
          {goal ? 'Save changes' : 'Add goal'}
        </Button>
      </div>
    </form>
  )
}

function AdjustForm({ goal, onDone }: { goal: Goal; onDone: () => void }) {
  const save = useSaveGoal()
  const [amount, setAmount] = useState('')
  const c = parse(amount)
  const current = toCents(goal.saved_amount)
  const apply = (sign: 1 | -1) => c && save.mutate({ id: goal.id, saved_amount: centsToAmount(Math.max(0, current + sign * c)) }, { onSuccess: onDone })

  return (
    <div className="flex flex-col gap-4">
      <TextField label="Amount" inputMode="decimal" placeholder="0.00" autoFocus value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))} />
      {save.error && <Alert tone="error">{save.error.message}</Alert>}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" disabled={!c} loading={save.isPending} onClick={() => apply(-1)}>
          − Take out
        </Button>
        <Button disabled={!c} loading={save.isPending} onClick={() => apply(1)}>
          + Add
        </Button>
      </div>
    </div>
  )
}
