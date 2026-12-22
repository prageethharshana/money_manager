import { useEffect, useState } from 'react'
import { Card } from '@/components/ui/Card'
import { Toggle } from '@/components/ui/Toggle'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { useProfile, useUpdateProfile } from '@/features/settings/useProfile'
import { currentSubscription, disablePush, enablePush, pushSupport, sendTestNotification } from '@/features/notifications/push'

export function NotificationsCard() {
  const { data: profile } = useProfile()
  const update = useUpdateProfile()
  const support = pushSupport()
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'error' | 'success' | 'info'; text: string } | null>(null)

  useEffect(() => {
    if (support !== 'supported') return
    currentSubscription()
      .then((s) => setEnabled(s != null && Notification.permission === 'granted'))
      .catch(() => setEnabled(false))
  }, [support])

  async function run(action: () => Promise<string | void>) {
    setBusy(true)
    setMessage(null)
    try {
      const text = await action()
      if (text) setMessage({ tone: 'success', text })
    } catch (e) {
      setMessage({ tone: 'error', text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const toggleDevice = (on: boolean) =>
    run(async () => {
      if (on) await enablePush()
      else await disablePush()
      setEnabled(on)
      return on ? 'Notifications are on for this device.' : undefined
    })

  return (
    <Card title="Notifications">
      <div className="flex flex-col gap-4">
        {support === 'needs-install' && (
          <Alert tone="info">
            On iPhone, notifications work only from the installed app. In Safari tap Share → <b>Add to Home Screen</b>, open
            Money Manager from your Home Screen, then come back here.
          </Alert>
        )}
        {support === 'unsupported' && <Alert tone="info">This browser doesn't support push notifications.</Alert>}
        {support === 'not-configured' && (
          <Alert tone="info">Push isn't set up for this build (VITE_VAPID_PUBLIC_KEY is missing).</Alert>
        )}

        {support === 'supported' && (
          <Toggle
            label="Push on this device"
            hint={enabled == null ? 'Checking…' : 'Budget warnings and bill reminders, 7am–9pm'}
            checked={!!enabled}
            onChange={(v) => !busy && enabled != null && void toggleDevice(v)}
          />
        )}

        {profile && (
          <>
            <Toggle
              label="Budget alerts"
              hint="When a category reaches 80% and 100% of its limit"
              checked={profile.notify_budget}
              onChange={(v) => update.mutate({ notify_budget: v })}
            />
            <Toggle
              label="Recurring reminders"
              hint="The day before and on the due date (manual items)"
              checked={profile.notify_recurring}
              onChange={(v) => update.mutate({ notify_recurring: v })}
            />
          </>
        )}

        {support === 'supported' && enabled && (
          <Button
            variant="secondary"
            loading={busy}
            onClick={() => run(async () => (await sendTestNotification(), 'Test sent — it should arrive in a few seconds.'))}
          >
            Send a test notification
          </Button>
        )}

        {message && <Alert tone={message.tone}>{message.text}</Alert>}
        {update.error && <Alert tone="error">{update.error.message}</Alert>}
      </div>
    </Card>
  )
}
