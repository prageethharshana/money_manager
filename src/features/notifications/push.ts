import { supabase } from '@/lib/supabase'

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
const ENABLED_FLAG = 'mm-push-enabled'

export type PushSupport = 'supported' | 'needs-install' | 'unsupported' | 'not-configured'

export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function pushSupport(): PushSupport {
  if (!VAPID_PUBLIC_KEY) return 'not-configured'
  // iPhone/iPad only allow Web Push for apps added to the Home Screen (iOS 16.4+).
  if (isIOS() && !isStandalone()) return 'needs-install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return 'supported'
}

function keyToBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4)
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('The app’s service worker is not running. Open the installed app (not dev mode) and try again.')), 8000),
    ),
  ])
  return reg
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'supported') return null
  const reg = await registration()
  return reg.pushManager.getSubscription()
}

/** Asks permission (must be called from a tap), subscribes this device and stores it. */
export async function enablePush(): Promise<void> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Notifications are blocked. Allow them for Money Manager in your device settings.'
        : 'Notification permission was not given.',
    )
  }
  const reg = await registration()
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(VAPID_PUBLIC_KEY!) }))
  const json = sub.toJSON()
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) throw new Error('The browser returned an incomplete subscription.')
  const { error } = await supabase.from('push_subscriptions').upsert(
    { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, user_agent: navigator.userAgent.slice(0, 300) },
    { onConflict: 'endpoint' },
  )
  if (error) throw new Error(error.message)
  localStorage.setItem(ENABLED_FLAG, '1')
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription()
  if (sub) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
    await sub.unsubscribe()
  }
  localStorage.removeItem(ENABLED_FLAG)
}

async function invokeNotify(mode: 'self' | 'test') {
  const { data, error } = await supabase.functions.invoke('send-notifications', { body: { mode } })
  if (error) {
    let message = error.message
    try {
      const body = await (error as { context?: Response }).context?.json()
      if (body?.error?.message) message = body.error.message
    } catch {
      /* keep the generic message */
    }
    throw new Error(message)
  }
  return data as { sent: number }
}

export const sendTestNotification = () => invokeNotify('test')

let timer: ReturnType<typeof setTimeout> | undefined
/**
 * After money changes, ask the server to check budget limits for this user right away
 * (the schedule also checks every 30 minutes). Debounced; silent on failure.
 */
export function checkAlertsSoon() {
  if (localStorage.getItem(ENABLED_FLAG) !== '1' || !navigator.onLine) return
  clearTimeout(timer)
  timer = setTimeout(() => void invokeNotify('self').catch(() => undefined), 4000)
}
