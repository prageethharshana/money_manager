import { useState } from 'react'
import { Outlet } from 'react-router'
import { BottomNav } from '@/app/layout/BottomNav'
import { AddSheet } from '@/app/layout/AddSheet'
import { OfflineBanner } from '@/components/OfflineBanner'
import { useProcessRecurring } from '@/features/recurring/useProcessRecurring'

/**
 * The page scrolls with the document (feels native on iOS); the bottom nav is fixed
 * and the content is padded so nothing hides behind it or the home indicator.
 */
export function AppShell() {
  const [addOpen, setAddOpen] = useState(false)
  useProcessRecurring()

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col pt-safe-top">
      <main className="flex-1 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
        <OfflineBanner />
        <Outlet />
      </main>
      <BottomNav onAdd={() => setAddOpen(true)} />
      <AddSheet open={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  )
}
