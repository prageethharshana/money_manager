import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ListOrdered, Trash2 } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { SelectField, TextField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { Toggle } from '@/components/ui/Toggle'
import { ColorPicker } from '@/components/ui/ColorPicker'
import { CURRENCIES, centsToAmount, fromCents, toCents, type Currency } from '@/lib/money'
import { ACCOUNT_TYPES, useDeleteAccount, useSaveAccount, type Account } from '@/features/accounts/api'
import { useProfile } from '@/features/settings/useProfile'

export type AccountSheetState = { mode: 'new' } | { mode: 'edit'; account: Account } | null

export function AccountSheet({ state, onClose }: { state: AccountSheetState; onClose: () => void }) {
  return (
    <Sheet open={state !== null} onClose={onClose} title={state?.mode === 'edit' ? 'Edit account' : 'New account'}>
      {state && <AccountForm account={state.mode === 'edit' ? state.account : null} onDone={onClose} />}
    </Sheet>
  )
}

function AccountForm({ account, onDone }: { account: Account | null; onDone: () => void }) {
  const { data: profile } = useProfile()
  const save = useSaveAccount()
  const remove = useDeleteAccount()

  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<Account['type']>(account?.type ?? 'bank')
  const [currency, setCurrency] = useState<Currency>((account?.currency ?? profile?.default_currency ?? 'LKR') as Currency)
  const [opening, setOpening] = useState(account ? fromCents(toCents(account.opening_balance)) : '0.00')
  const [color, setColor] = useState(account?.color ?? '#3b82f6')
  const [archived, setArchived] = useState(account?.archived ?? false)
  const [touched, setTouched] = useState(false)

  let openingCents: number | null = null
  try {
    openingCents = toCents(opening || '0')
  } catch {
    openingCents = null
  }
  const errors = {
    name: !name.trim() ? 'Give the account a name' : undefined,
    opening: openingCents === null ? 'Enter a valid amount (use - for money owed)' : undefined,
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (errors.name || errors.opening || openingCents === null) return
    save.mutate(
      {
        id: account?.id,
        name: name.trim(),
        type,
        currency,
        opening_balance: centsToAmount(openingCents),
        icon: ACCOUNT_TYPES.find((t) => t.value === type)?.icon ?? 'wallet',
        color,
        archived,
      },
      { onSuccess: onDone },
    )
  }

  function onDelete() {
    if (!account || !confirm(`Delete the account "${account.name}"?`)) return
    remove.mutate(account.id, { onSuccess: onDone })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <TextField
        label="Name"
        placeholder="e.g. Commercial Bank, Visa card"
        value={name}
        maxLength={60}
        autoFocus={!account}
        onChange={(e) => setName(e.target.value)}
        error={touched ? errors.name : undefined}
      />
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Type" value={type} onChange={(e) => setType(e.target.value as Account['type'])}>
          {ACCOUNT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Currency"
          value={currency}
          onChange={(e) => setCurrency(e.target.value as Currency)}
          disabled={!!account}
          hint={account ? "Can't change after creating" : undefined}
        >
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </SelectField>
      </div>
      <TextField
        label={`Opening balance (${currency})`}
        inputMode="decimal"
        value={opening}
        onChange={(e) => setOpening(e.target.value.replace(/[^\d.,-]/g, ''))}
        error={touched ? errors.opening : undefined}
        hint={type === 'credit_card' ? 'For a card with an outstanding bill, enter a negative number, e.g. -25000' : 'The balance before your first transaction in this app.'}
      />
      <ColorPicker value={color} onChange={setColor} />
      {account && (
        <Toggle label="Archived" hint="Hidden from pickers; history and balance are kept." checked={archived} onChange={setArchived} />
      )}

      {(save.error || remove.error) && <Alert tone="error">{(save.error ?? remove.error)?.message}</Alert>}

      {account && (
        <Link to={`/transactions?account=${account.id}`} className="flex items-center gap-2 text-sm font-semibold text-brand">
          <ListOrdered className="size-4" aria-hidden /> View transactions
        </Link>
      )}

      <div className="flex gap-3">
        {account && (
          <Button variant="danger" onClick={onDelete} loading={remove.isPending} aria-label="Delete account">
            <Trash2 className="size-5" aria-hidden />
          </Button>
        )}
        <Button type="submit" block loading={save.isPending}>
          {account ? 'Save changes' : 'Add account'}
        </Button>
      </div>
    </form>
  )
}
