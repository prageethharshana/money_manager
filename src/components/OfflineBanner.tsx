import { CloudOff } from 'lucide-react'
import { useOnline } from '@/hooks/useOnline'

/** Shown while the device has no connection: data on screen is the last saved copy. */
export function OfflineBanner() {
  const online = useOnline()
  if (online) return null
  return (
    <div role="status" className="sticky top-0 z-30 -mx-4 mb-2 flex items-center gap-2 border-b border-line bg-surface-2 px-4 py-2 text-sm">
      <CloudOff className="size-4 shrink-0 text-warn" aria-hidden />
      <span className="flex-1">You're offline — showing your last saved data. Changes will sync when you reconnect.</span>
    </div>
  )
}
