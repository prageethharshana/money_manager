import { Repeat, Zap } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { formatMoney, type Currency } from '@/lib/money'
import { formatShortDate } from '@/lib/dates'
import type { Account } from '@/features/accounts/api'
import { frequencyText, usePostRecurring, type Recurring } from '@/features/recurring/api'

export function RecurringRow({
  item,
  accounts,
  showActions,
  onEdit,
}: {
  item: Recurring
  accounts: Map<string, Account>
  showActions: boolean
  onEdit?: () => void
}) {
  const post = usePostRecurring()
  const currency = (accounts.get(item.account_id)?.currency ?? 'LKR') as Currency
  const sign = item.type === 'income' ? '+' : item.type === 'expense' ? '−' : ''

  return (
    <li className="px-3 py-3">
      <button type="button" onClick={onEdit} disabled={!onEdit} className="flex w-full items-center gap-3 text-left">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-brand" aria-hidden>
          {item.auto_create ? <Zap className="size-5" /> : <Repeat className="size-5" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{item.name}</span>
          <span className="block truncate text-sm text-muted">
            {frequencyText(item)} · {item.active ? `next ${formatShortDate(item.next_due_date)}` : 'paused'}
            {item.auto_create ? ' · automatic' : ''}
          </span>
        </span>
        <span className={`font-semibold tabular-nums ${item.type === 'income' ? 'text-income' : ''}`}>
          {sign}
          {formatMoney(item.amount, currency)}
        </span>
      </button>
      {showActions && (
        <div className="mt-2 flex gap-2 pl-13">
          <Button className="min-h-9 flex-1 text-sm" loading={post.isPending && !post.variables?.skip} onClick={() => post.mutate({ id: item.id, skip: false })}>
            Add now
          </Button>
          <Button variant="secondary" className="min-h-9 flex-1 text-sm" loading={post.isPending && post.variables?.skip} onClick={() => post.mutate({ id: item.id, skip: true })}>
            Skip
          </Button>
        </div>
      )}
      {post.error && <p className="mt-1 text-sm text-expense">{post.error.message}</p>}
    </li>
  )
}
