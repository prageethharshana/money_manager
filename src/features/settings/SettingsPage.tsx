import { Link } from 'react-router'
import { ChevronRight, Monitor, Moon, Repeat, Shapes, Sparkles, Sun, Target, TrendingUp, Wallet, type LucideIcon } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { useTheme } from '@/hooks/useTheme'
import type { ThemePreference } from '@/app/providers/ThemeProvider'
import { ProfileSettings } from '@/features/settings/ProfileSettings'
import { AccountSettings } from '@/features/settings/AccountSettings'
import { NotificationsCard } from '@/features/notifications/NotificationsCard'
import { ExportCard } from '@/features/settings/ExportCard'

const THEMES: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'system', label: 'System', icon: Monitor },
]

const MANAGE_LINKS = [
  { to: '/accounts', label: 'Accounts', hint: 'Bank, cash, cards — LKR & USD', icon: Wallet },
  { to: '/categories', label: 'Categories', hint: 'Rename, re-order, sub-categories', icon: Shapes },
  { to: '/investments', label: 'Investments', hint: 'Holdings, allocations, returns', icon: TrendingUp },
  { to: '/recurring', label: 'Recurring', hint: 'Salary, rent, subscriptions', icon: Repeat },
  { to: '/goals', label: 'Savings goals', hint: 'Targets and progress', icon: Target },
  { to: '/rules', label: 'Merchant rules', hint: 'How imports are auto-categorised', icon: Sparkles },
]

export function SettingsPage() {
  const { preference, setPreference } = useTheme()

  return (
    <>
      <PageHeader title="Settings" />
      <div className="flex flex-col gap-4">
        <nav aria-label="Manage" className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {MANAGE_LINKS.map(({ to, label, hint, icon: Icon }) => (
            <Link key={to} to={to} className="flex min-h-14 items-center gap-3 px-4 py-3 active:bg-surface-2">
              <span className="flex size-9 items-center justify-center rounded-xl bg-brand/15 text-brand">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="flex-1">
                <span className="block font-medium">{label}</span>
                <span className="block text-sm text-muted">{hint}</span>
              </span>
              <ChevronRight className="size-5 text-muted" aria-hidden />
            </Link>
          ))}
        </nav>
        <ProfileSettings />
        <Card title="Appearance">
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Theme">
            {THEMES.map(({ value, label, icon: Icon }) => {
              const active = preference === value
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPreference(value)}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border text-sm font-medium transition-colors ${
                    active ? 'border-brand bg-brand/15 text-brand' : 'border-line bg-surface-2 text-muted'
                  }`}
                >
                  <Icon className="size-5" aria-hidden />
                  {label}
                </button>
              )
            })}
          </div>
        </Card>

        <NotificationsCard />
        <ExportCard />
        <AccountSettings />

        <p className="text-center text-xs text-muted">Money Manager v{__APP_VERSION__}</p>
      </div>
    </>
  )
}
