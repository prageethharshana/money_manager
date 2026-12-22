import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info } from 'lucide-react'

const STYLES = {
  error: { cls: 'border-expense/30 bg-expense/10 text-expense', Icon: CircleAlert },
  success: { cls: 'border-income/30 bg-income/10 text-income', Icon: CircleCheck },
  info: { cls: 'border-brand/30 bg-brand/10 text-brand', Icon: Info },
} as const

export function Alert({ tone = 'info', children }: { tone?: keyof typeof STYLES; children: ReactNode }) {
  const { cls, Icon } = STYLES[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-xl border p-3 text-sm ${cls}`}>
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="flex-1 text-fg">{children}</div>
    </div>
  )
}
