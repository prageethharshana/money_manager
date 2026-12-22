import { useState, type FormEvent } from 'react'
import { Card } from '@/components/ui/Card'
import { SelectField, TextField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { CURRENCIES, type Currency } from '@/lib/money'
import { useProfile, useUpdateProfile, type Profile } from '@/features/settings/useProfile'

const DAYS = Array.from({ length: 28 }, (_, i) => i + 1)
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`

export function ProfileSettings() {
  const { data: profile, isPending, error } = useProfile()

  return (
    <Card title="Profile">
      {isPending ? (
        <div className="h-48 animate-pulse rounded-xl bg-surface-2" />
      ) : error ? (
        <Alert tone="error">Couldn't load your profile: {error.message}</Alert>
      ) : (
        <ProfileForm key={profile.updated_at} profile={profile} />
      )}
    </Card>
  )
}

function ProfileForm({ profile }: { profile: Profile }) {
  const update = useUpdateProfile()
  const [name, setName] = useState(profile.display_name ?? '')
  const [currency, setCurrency] = useState<Currency>(profile.default_currency as Currency)
  const [startDay, setStartDay] = useState(profile.month_start_day)

  const dirty =
    name.trim() !== (profile.display_name ?? '') ||
    currency !== profile.default_currency ||
    startDay !== profile.month_start_day

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    update.mutate({ display_name: name.trim() || null, default_currency: currency, month_start_day: startDay })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <TextField label="Display name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      <SelectField
        label="Default currency"
        value={currency}
        onChange={(e) => setCurrency(e.target.value as Currency)}
        hint="Used for new accounts and budgets. Each account keeps its own currency."
      >
        {CURRENCIES.map((c) => (
          <option key={c} value={c}>
            {c === 'LKR' ? 'LKR — Sri Lankan Rupee' : 'USD — US Dollar'}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Month starts on"
        value={startDay}
        onChange={(e) => setStartDay(Number(e.target.value))}
        hint="E.g. pick your salary day so each 'month' runs payday to payday."
      >
        {DAYS.map((d) => (
          <option key={d} value={d}>
            {ordinal(d)} of the month
          </option>
        ))}
      </SelectField>
      {update.error && <Alert tone="error">Couldn't save: {update.error.message}</Alert>}
      {update.isSuccess && !dirty && <Alert tone="success">Saved.</Alert>}
      <Button type="submit" loading={update.isPending} disabled={!dirty}>
        Save
      </Button>
    </form>
  )
}
