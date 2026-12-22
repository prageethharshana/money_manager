import type { ReactNode } from 'react'

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 pt-safe-top pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <div className="mb-8 flex flex-col items-center text-center">
        <img src="/logo.svg" alt="" className="mb-4 size-16 rounded-2xl shadow-lg shadow-brand/20" />
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}
