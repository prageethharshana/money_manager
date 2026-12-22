import { useNavigate } from 'react-router'
import { ArrowLeftRight, ChevronRight, PenLine, ScanText, type LucideIcon } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'

interface Action {
  label: string
  hint: string
  icon: LucideIcon
  to: string
}

const ACTIONS: Action[] = [
  { label: 'Add transaction', hint: 'Income or expense, entered by hand', icon: PenLine, to: '/transactions?new=1' },
  { label: 'Import from screenshot', hint: 'Statement, SMS alert or receipt', icon: ScanText, to: '/import' },
  { label: 'Transfer', hint: 'Move money between your accounts', icon: ArrowLeftRight, to: '/transactions?new=transfer' },
]

export function AddSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()

  return (
    <Sheet open={open} onClose={onClose} title="Add">
      <ul className="flex flex-col gap-2">
        {ACTIONS.map(({ label, hint, icon: Icon, to }) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => {
                onClose()
                navigate(to)
              }}
              className="flex w-full items-center gap-4 rounded-2xl bg-surface-2 p-4 text-left active:opacity-80"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-brand">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="flex-1">
                <span className="block font-semibold">{label}</span>
                <span className="block text-sm text-muted">{hint}</span>
              </span>
              <ChevronRight className="size-5 text-muted" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
