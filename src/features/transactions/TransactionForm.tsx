import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Trash2 } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { Segmented } from '@/components/ui/Segmented'
import { SelectField, TextField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { CategoryPicker } from '@/features/categories/CategoryPicker'
import { useAccounts } from '@/features/accounts/api'
import { useInvestments } from '@/features/investments/api'
import {
  useDeleteTransactions,
  useSaveTransaction,
  type Transaction,
  type TransactionType,
} from '@/features/transactions/api'
import { centsToAmount, fromCents, toCents } from '@/lib/money'
import { todayISO } from '@/lib/dates'

const LAST_ACCOUNT_KEY = 'mm-last-account'

const TYPE_OPTIONS = [
  { value: 'expense' as const, label: 'Expense', activeClass: 'bg-expense text-white shadow' },
  { value: 'income' as const, label: 'Income', activeClass: 'bg-income text-white shadow' },
  { value: 'transfer' as const, label: 'Transfer', activeClass: 'bg-brand text-white shadow' },
]

export interface TransactionPreset {
  category_id?: string | null
  investment_id?: string | null
  merchant?: string
}

export type TransactionSheetState =
  | { mode: 'new'; type: TransactionType; preset?: TransactionPreset }
  | { mode: 'edit'; transaction: Transaction }
  | null

export function TransactionSheet({ state, onClose }: { state: TransactionSheetState; onClose: () => void }) {
  const title = state?.mode === 'edit' ? 'Edit transaction' : 'New transaction'
  return (
    <Sheet open={state !== null} onClose={onClose} title={title}>
      {state && <TransactionForm state={state} onDone={onClose} />}
    </Sheet>
  )
}

function parseAmount(s: string): number | null {
  try {
    const c = toCents(s)
    return c > 0 ? c : null
  } catch {
    return null
  }
}

function TransactionForm({ state, onDone }: { state: NonNullable<TransactionSheetState>; onDone: () => void }) {
  const existing = state.mode === 'edit' ? state.transaction : null
  const preset = state.mode === 'new' ? state.preset : undefined
  const { data: investments = [] } = useInvestments()
  const { data: allAccounts = [] } = useAccounts()
  const save = useSaveTransaction()
  const remove = useDeleteTransactions()

  // Archived accounts stay selectable only if this transaction already uses them.
  const accounts = useMemo(
    () =>
      allAccounts.filter(
        (a) => !a.archived || a.id === existing?.account_id || a.id === existing?.to_account_id,
      ),
    [allAccounts, existing],
  )

  const defaultAccount = () => {
    const last = localStorage.getItem(LAST_ACCOUNT_KEY)
    return accounts.find((a) => a.id === last)?.id ?? accounts[0]?.id ?? ''
  }

  const [type, setType] = useState<TransactionType>(existing?.type ?? (state.mode === 'new' ? state.type : 'expense'))
  const [amount, setAmount] = useState(existing ? fromCents(toCents(existing.amount)) : '')
  const [toAmount, setToAmount] = useState(existing?.to_amount != null ? fromCents(toCents(existing.to_amount)) : '')
  const [categoryId, setCategoryId] = useState<string | null>(existing?.category_id ?? preset?.category_id ?? null)
  const [accountId, setAccountId] = useState(existing?.account_id ?? defaultAccount())
  const [toAccountId, setToAccountId] = useState(existing?.to_account_id ?? '')
  const [date, setDate] = useState(existing?.date ?? todayISO())
  const [merchant, setMerchant] = useState(existing?.merchant ?? preset?.merchant ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [investmentId, setInvestmentId] = useState(existing?.investment_id ?? preset?.investment_id ?? '')
  const [touched, setTouched] = useState(false)

  // Accounts may still be loading when the sheet opens from the "+" menu.
  useEffect(() => {
    if (!accountId && accounts.length) setAccountId(defaultAccount())
  }, [accounts, accountId])

  const account = accounts.find((a) => a.id === accountId)
  const toAccount = accounts.find((a) => a.id === toAccountId)
  const crossCurrency = type === 'transfer' && !!account && !!toAccount && account.currency !== toAccount.currency

  const amountCents = parseAmount(amount)
  const toAmountCents = parseAmount(toAmount)
  const errors = {
    amount: amountCents === null ? 'Enter an amount greater than 0' : undefined,
    account: !accountId ? 'Choose an account' : undefined,
    toAccount:
      type !== 'transfer'
        ? undefined
        : !toAccountId
          ? 'Choose the account receiving the money'
          : toAccountId === accountId
            ? 'Pick a different account'
            : undefined,
    toAmount: crossCurrency && toAmountCents === null ? `Enter the amount received in ${toAccount?.currency}` : undefined,
  }
  const valid = !Object.values(errors).some(Boolean)

  function changeType(t: TransactionType) {
    setType(t)
    if (t !== type) setCategoryId(null) // income and expense categories differ
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (!valid || amountCents === null) return
    const isTransfer = type === 'transfer'
    save.mutate(
      {
        id: existing?.id,
        type,
        date,
        amount: centsToAmount(amountCents),
        account_id: accountId,
        to_account_id: isTransfer ? toAccountId : null,
        to_amount: isTransfer && crossCurrency && toAmountCents ? centsToAmount(toAmountCents) : null,
        category_id: isTransfer ? null : categoryId,
        investment_id: type === 'income' ? investmentId || null : null,
        merchant: merchant.trim() || null,
        description: description.trim() || null,
        note: note.trim() || null,
      },
      {
        onSuccess: () => {
          localStorage.setItem(LAST_ACCOUNT_KEY, accountId)
          onDone()
        },
      },
    )
  }

  function onDelete() {
    if (!existing || !confirm('Delete this transaction?')) return
    remove.mutate([existing.id], { onSuccess: onDone })
  }

  if (allAccounts.length === 0) {
    return (
      <Alert tone="info">
        You need an account first.{' '}
        <Link to="/accounts" className="font-semibold text-brand">
          Add an account
        </Link>
      </Alert>
    )
  }

  const show = (msg?: string) => (touched ? msg : undefined)

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <Segmented label="Type" options={TYPE_OPTIONS} value={type} onChange={changeType} />

      <div>
        <label htmlFor="tx-amount" className="text-sm font-medium text-muted">
          Amount
        </label>
        <div className="mt-1.5 flex items-center gap-2 rounded-2xl border border-line bg-surface-2 px-4 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/30">
          <span className="text-lg font-semibold text-muted">{account?.currency ?? ''}</span>
          <input
            id="tx-amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            autoFocus={!existing}
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
            aria-invalid={!!show(errors.amount)}
            className={`h-16 w-full bg-transparent text-3xl font-bold tabular-nums outline-none placeholder:text-muted/50 ${
              type === 'income' ? 'text-income' : type === 'expense' ? 'text-expense' : 'text-fg'
            }`}
          />
        </div>
        {show(errors.amount) && <p className="mt-1.5 text-sm text-expense">{errors.amount}</p>}
      </div>

      {type !== 'transfer' && (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-muted">Category</span>
          <CategoryPicker type={type} value={categoryId} onChange={setCategoryId} />
        </div>
      )}

      <div className={type === 'transfer' ? 'grid grid-cols-2 gap-3' : ''}>
        <SelectField
          label={type === 'transfer' ? 'From' : 'Account'}
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          error={show(errors.account)}
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({a.currency})
            </option>
          ))}
        </SelectField>
        {type === 'transfer' && (
          <SelectField
            label="To"
            value={toAccountId}
            onChange={(e) => setToAccountId(e.target.value)}
            error={show(errors.toAccount)}
          >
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

      {crossCurrency && (
        <TextField
          label={`Amount received (${toAccount?.currency})`}
          inputMode="decimal"
          placeholder="0.00"
          value={toAmount}
          onChange={(e) => setToAmount(e.target.value.replace(/[^\d.,]/g, ''))}
          error={show(errors.toAmount)}
          hint="Different currencies: enter what actually arrived."
        />
      )}

      {type === 'income' && investments.some((i) => !i.archived || i.id === investmentId) && (
        <SelectField
          label="From investment (optional)"
          value={investmentId}
          onChange={(e) => setInvestmentId(e.target.value)}
          hint="Mark this income as a return from one of your investments."
        >
          <option value="">Not an investment return</option>
          {investments
            .filter((i) => !i.archived || i.id === investmentId)
            .map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
        </SelectField>
      )}

      <TextField label="Date" type="date" value={date} max="2100-12-31" onChange={(e) => setDate(e.target.value || todayISO())} />
      <TextField
        label={type === 'income' ? 'From (payer)' : type === 'transfer' ? 'Label' : 'Merchant / payee'}
        placeholder={type === 'expense' ? 'e.g. Keells, Dialog, Uber' : undefined}
        value={merchant}
        maxLength={120}
        onChange={(e) => setMerchant(e.target.value)}
      />
      {(description || existing?.source === 'ai_import') && (
        <TextField label="Description" value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} />
      )}
      <TextField label="Note" placeholder="Optional" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />

      {(save.error || remove.error) && <Alert tone="error">{(save.error ?? remove.error)?.message}</Alert>}

      <div className="flex gap-3">
        {existing && (
          <Button variant="danger" onClick={onDelete} loading={remove.isPending} aria-label="Delete transaction">
            <Trash2 className="size-5" aria-hidden />
          </Button>
        )}
        <Button type="submit" block loading={save.isPending}>
          {existing ? 'Save changes' : 'Add transaction'}
        </Button>
      </div>
    </form>
  )
}
