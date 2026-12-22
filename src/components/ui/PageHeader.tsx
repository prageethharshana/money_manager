import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ChevronLeft } from 'lucide-react'

interface Props {
  title: string
  subtitle?: string
  action?: ReactNode
  /** Shows a back link to this path */
  back?: { to: string; label: string }
}

export function PageHeader({ title, subtitle, action, back }: Props) {
  return (
    <header className="pt-4 pb-4">
      {back && (
        <Link to={back.to} className="-ml-1.5 mb-1 inline-flex min-h-9 items-center text-brand">
          <ChevronLeft className="size-5" aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
          <h1 className="truncate text-3xl font-bold tracking-tight">{title}</h1>
        </div>
        {action}
      </div>
    </header>
  )
}
