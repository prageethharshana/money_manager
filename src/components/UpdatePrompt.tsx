import { useRegisterSW } from 'virtual:pwa-register/react'

/** Shows a small banner when a new version of the app has been deployed. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!needRefresh) return null

  return (
    <div className="fixed inset-x-4 top-[calc(0.75rem+env(safe-area-inset-top))] z-50 mx-auto flex max-w-lg animate-fade-in items-center gap-3 rounded-2xl border border-line bg-surface p-3 shadow-xl">
      <p className="flex-1 text-sm">A new version is available.</p>
      <button type="button" onClick={() => setNeedRefresh(false)} className="px-2 py-2 text-sm text-muted">
        Later
      </button>
      <button
        type="button"
        onClick={() => updateServiceWorker(true)}
        className="rounded-xl bg-brand px-3 py-2 text-sm font-semibold text-white"
      >
        Update
      </button>
    </div>
  )
}
