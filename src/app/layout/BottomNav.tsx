import { NavLink } from 'react-router'
import { House, ListOrdered, Plus, PiggyBank, Settings, type LucideIcon } from 'lucide-react'

interface Tab {
  to: string
  label: string
  icon: LucideIcon
}

const LEFT: Tab[] = [
  { to: '/', label: 'Home', icon: House },
  { to: '/transactions', label: 'Activity', icon: ListOrdered },
]
const RIGHT: Tab[] = [
  { to: '/budgets', label: 'Budget', icon: PiggyBank },
  { to: '/settings', label: 'Settings', icon: Settings },
]

function TabLink({ to, label, icon: Icon }: Tab) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors select-none ${
          isActive ? 'text-brand' : 'text-muted active:text-fg'
        }`
      }
    >
      <Icon className="size-6" strokeWidth={2} aria-hidden />
      {label}
    </NavLink>
  )
}

export function BottomNav({ onAdd }: { onAdd: () => void }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/90 pb-safe-bottom backdrop-blur-lg"
    >
      <div className="mx-auto flex max-w-lg items-center px-2">
        {LEFT.map((t) => (
          <TabLink key={t.to} {...t} />
        ))}
        <div className="flex flex-1 justify-center">
          <button
            type="button"
            onClick={onAdd}
            aria-label="Add"
            className="-mt-6 flex size-14 items-center justify-center rounded-full bg-brand text-white shadow-lg shadow-brand/30 transition-transform active:scale-95"
          >
            <Plus className="size-7" strokeWidth={2.5} aria-hidden />
          </button>
        </div>
        {RIGHT.map((t) => (
          <TabLink key={t.to} {...t} />
        ))}
      </div>
    </nav>
  )
}
