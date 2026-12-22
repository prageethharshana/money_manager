import { ArrowLeftRight, Check } from 'lucide-react'
import { IconBadge } from '@/components/ui/IconBadge'
import { formatMoney, type Currency } from '@/lib/money'
import { categoryLabel, type Category } from '@/features/categories/api'
import type { Account } from '@/features/accounts/api'
import type { Transaction } from '@/features/transactions/api'

interface Props {
  tx: Transaction
  accounts: Map<string, Account>
  categories: Map<string, Category>
  selectMode: boolean
  selected: boolean
  onPress: (tx: Transaction) => void
}

export function TransactionRow({ tx, accounts, categories, selectMode, selected, onPress }: Props) {
  const account = accounts.get(tx.account_id)
  const toAccount = tx.to_account_id ? accounts.get(tx.to_account_id) : undefined
  const category = tx.category_id ? categories.get(tx.category_id) : undefined
  const currency = (account?.currency ?? 'LKR') as Currency
  const isTransfer = tx.type === 'transfer'
  const catLabel = categoryLabel(categories, tx.category_id)

  const title = tx.merchant || tx.description || (isTransfer ? 'Transfer' : catLabel)
  const subtitle = isTransfer
    ? `${account?.name ?? '?'} → ${toAccount?.name ?? '?'}`
    : `${catLabel} · ${account?.name ?? ''}`

  const sign = tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''
  const amountColor = tx.type === 'income' ? 'text-income' : tx.type === 'expense' ? 'text-fg' : 'text-muted'

  return (
    <button
      type="button"
      onClick={() => onPress(tx)}
      aria-pressed={selectMode ? selected : undefined}
      className={`flex w-full items-center gap-3 px-3 py-3 text-left transition active:bg-surface-2 ${
        selected ? 'bg-brand/10' : ''
      }`}
    >
      {selectMode && (
        <span
          className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${
            selected ? 'border-brand bg-brand text-white' : 'border-line'
          }`}
          aria-hidden
        >
          {selected && <Check className="size-4" strokeWidth={3} />}
        </span>
      )}
      {isTransfer ? (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-brand" aria-hidden>
          <ArrowLeftRight className="size-5" />
        </span>
      ) : (
        <IconBadge icon={category?.icon} color={category?.color} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        <span className={`block truncate text-sm ${tx.category_id || isTransfer ? 'text-muted' : 'text-amber-500'}`}>
          {subtitle}
        </span>
      </span>
      <span className="text-right">
        <span className={`block font-semibold tabular-nums ${amountColor}`}>
          {sign}
          {formatMoney(tx.amount, currency)}
        </span>
        {isTransfer && tx.to_amount != null && toAccount && (
          <span className="block text-xs text-muted tabular-nums">
            → {formatMoney(tx.to_amount, toAccount.currency as Currency)}
          </span>
        )}
      </span>
    </button>
  )
}
