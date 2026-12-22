import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { SelectField, TextField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { Toggle } from '@/components/ui/Toggle'
import { Segmented } from '@/components/ui/Segmented'
import { CategoryOptions } from '@/features/categories/CategoryOptions'
import { useCategories } from '@/features/categories/api'
import { useAccounts } from '@/features/accounts/api'
import { centsToAmount, fromCents, toCents } from '@/lib/money'
import { todayISO } from '@/lib/dates'
import {
  FREQUENCIES,
  useDeleteRecurring,
  useSaveRecurring,
  type Recurring,
} from '@/features/recurring/api'

export type RecurringSheetState = { mode: 'new' } | { mode: 'edit'; item: Recurring } | null

export function RecurringSheet({ state, onClose }: { state: RecurringSheetState; onClose: () => void }) {
  return (
    <Sheet open={state !== null} onClose={onClose} title={state?.mode === 'edit' ? 'Edit recurring' : 'New recurring'}>
      {state && <RecurringForm item={state.mode === 'edit' ? state.item : null} onDone={onClose} />}
    </Sheet>
  )
}

const parse = (s: string) => {
  try {
    const c = toCents(s)
    return c > 0 ? c : null
  } catch {
    return null
  }
}

function RecurringForm({ item, onDone }: { item: Recurring | null; onDone: () => void }) {
  const { data: categories = [] } = useCategories()
  const { data: allAccounts = [] } = useAccounts()
  const accounts = allAccounts.filter((a) => !a.archived || a.id === item?.account_id || a.id === item?.to_account_id)
  const save = useSaveRecurring()
  const remove = useDeleteRecurring()

  const [name, setName] = useState(item?.name ?? '')
  const [type, setType] = useState<Recurring['type']>(item?.type ?? 'expense')
  const [amount, setAmount] = useState(item ? fromCents(toCents(item.amount)) : '')
  const [toAmount, setToAmount] = useState(item?.to_amount != null ? fromCents(toCents(item.to_amount)) : '')
  const [categoryId, setCategoryId] = useState(item?.category_id ?? '')
  const [accountId, setAccountId] = useState(item?.account_id ?? accounts[0]?.id ?? '')
  const [toAccountId, setToAccountId] = useState(item?.to_account_id ?? '')
  const [frequency, setFrequency] = useState<Recurring['frequency']>(item?.frequency ?? 'monthly')
  const [interval, setInterval] = useState(String(item?.interval_count ?? 1))
  const [nextDue, setNextDue] = useState(item?.next_due_date ?? todayISO())
  const [endDate, setEndDate] = useState(item?.end_date ?? '')
  const [autoCreate, setAutoCreate] = useState(item?.auto_create ?? false)
  const [active, setActive] = useState(item?.active ?? true)
  const [note, setNote] = useState(item?.note ?? '')
  const [touched, setTouched] = useState(false)

  const account = accounts.find((a) => a.id === accountId)
  const toAccount = accounts.find((a) => a.id === toAccountId)
  const cross = type === 'transfer' && !!account && !!toAccount && account.currency !== toAccount.currency
  const amountC = parse(amount)
  const toAmountC = parse(toAmount)
  const intervalN = Number(interval)
  const errors = {
    name: !name.trim() ? 'Give it a name, e.g. Rent' : undefined,
    amount: amountC === null ? 'Enter an amount' : undefined,
    account: !accountId ? 'Choose an account' : undefined,
    toAccount: type === 'transfer' && (!toAccountId || toAccountId === accountId) ? 'Choose a different account' : undefined,
    toAmount: cross && toAmountC === null ? 'Enter the amount received' : undefined,
    interval: !Number.isInteger(intervalN) || intervalN < 1 || intervalN > 365 ? '1–365' : undefined,
    endDate: endDate && endDate < nextDue ? 'Must be after the next date' : undefined,
  }
  const valid = !Object.values(errors).some(Boolean)
  const show = (m?: string) => (touched ? m : undefined)

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (!valid || amountC === null) return
    const isTransfer = type === 'transfer'
    save.mutate(
      {
        id: item?.id,
        name: name.trim(),
        type,
        amount: centsToAmount(amountC),
        to_amount: isTransfer && cross && toAmountC ? centsToAmount(toAmountC) : null,
        category_id: isTransfer ? null : categoryId || null,
        account_id: accountId,
        to_account_id: isTransfer ? toAccountId : null,
        merchant: null,
        note: note.trim() || null,
        frequency,
        interval_count: intervalN,
        // the anchor for "same day each month" is the first date of the series
        start_date: item && item.frequency === frequency && item.next_due_date === nextDue ? item.start_date : nextDue,
        next_due_date: nextDue,
        end_date: endDate || null,
        auto_create: autoCreate,
        active,
      },
      { onSuccess: onDone },
    )
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <TextField label="Name" placeholder="e.g. Rent, Salary, Netflix" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} error={show(errors.name)} />
      <Segmented
        label="Type"
        value={type}
        onChange={(t) => {
          setType(t)
          setCategoryId('')
        }}
        options={[
          { value: 'expense', label: 'Expense', activeClass: 'bg-expense text-white shadow' },
          { value: 'income', label: 'Income', activeClass: 'bg-income text-white shadow' },
          { value: 'transfer', label: 'Transfer', activeClass: 'bg-brand text-white shadow' },
        ]}
      />
      <TextField
        label={`Amount${account ? ` (${account.currency})` : ''}`}
        inputMode="decimal"
        placeholder="0.00"
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
        error={show(errors.amount)}
      />
      {type !== 'transfer' && (
        <SelectField label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Uncategorised</option>
          <CategoryOptions categories={categories} types={[type]} />
        </SelectField>
      )}
      <div className={type === 'transfer' ? 'grid grid-cols-2 gap-3' : ''}>
        <SelectField label={type === 'transfer' ? 'From' : 'Account'} value={accountId} onChange={(e) => setAccountId(e.target.value)} error={show(errors.account)}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({a.currency})
            </option>
          ))}
        </SelectField>
        {type === 'transfer' && (
          <SelectField label="To" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} error={show(errors.toAccount)}>
            <option value="">Choose…</option>
            {accounts
              .filter((a) => a.id !== accountId)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </option>
              ))}
          </SelectField>
        )}
      </div>
      {cross && (
        <TextField
          label={`Amount received (${toAccount?.currency})`}
          inputMode="decimal"
          value={toAmount}
          onChange={(e) => setToAmount(e.target.value.replace(/[^\d.,]/g, ''))}
          error={show(errors.toAmount)}
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Repeats" value={frequency} onChange={(e) => setFrequency(e.target.value as Recurring['frequency'])}>
          {FREQUENCIES.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </SelectField>
        <TextField
          label={`Every … ${FREQUENCIES.find((f) => f.value === frequency)?.unit}s`}
          inputMode="numeric"
          value={interval}
          onChange={(e) => setInterval(e.target.value.replace(/\D/g, ''))}
          error={show(errors.interval)}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Next date" type="date" value={nextDue} onChange={(e) => setNextDue(e.target.value || todayISO())} />
        <TextField label="Ends (optional)" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} error={show(errors.endDate)} />
      </div>
      <Toggle
        label="Add automatically"
        hint="Creates the transaction when it's due. Off = you get a reminder and confirm it."
        checked={autoCreate}
        onChange={setAutoCreate}
      />
      {item && <Toggle label="Active" checked={active} onChange={setActive} />}
      <TextField label="Note" placeholder="Optional" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
      {(save.error || remove.error) && <Alert tone="error">{(save.error ?? remove.error)?.message}</Alert>}
      <div className="flex gap-3">
        {item && (
          <Button
            variant="danger"
            aria-label="Delete recurring"
            loading={remove.isPending}
            onClick={() => confirm(`Delete "${item.name}"? Transactions already created are kept.`) && remove.mutate(item.id, { onSuccess: onDone })}
          >
            <Trash2 className="size-5" aria-hidden />
          </Button>
        )}
        <Button type="submit" block loading={save.isPending}>
          {item ? 'Save changes' : 'Add recurring'}
        </Button>
      </div>
    </form>
  )
}
