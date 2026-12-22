// send-notifications: Web Push alerts for budget limits (80% / 100%) and recurring reminders.
//   mode "cron": called by pg_cron every 30 min with x-cron-secret; checks every user with a push subscription.
//   mode "self": called by the signed-in app after saving transactions; checks only the caller.
//   mode "test": sends a test notification to the caller's devices.
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, optional APP_TIMEZONE (default Asia/Colombo).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { ApiError, corsHeaders, errorResponse, json } from '../_shared/http.ts'

const TZ = Deno.env.get('APP_TIMEZONE') ?? 'Asia/Colombo'

interface Payload {
  title: string
  body: string
  url: string
  tag: string
}

// ---------- date helpers (in the user's timezone) ----------
function localToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}
function localHour(): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(new Date()))
}
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
function addDays(isoDate: string, n: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  return iso(new Date(Date.UTC(y, m - 1, d + n)))
}
/** Budget period containing `today` for a month start day (same rule as the app). */
function periodRange(today: string, startDay: number) {
  const [y, m, d] = today.split('-').map(Number)
  const month = d < startDay ? m - 2 : m - 1
  const start = new Date(Date.UTC(y, month, startDay))
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, startDay - 1))
  return { from: iso(start), to: iso(end) }
}
const cents = (v: number | string) => Math.round(Number(v) * 100)
const money = (c: number, currency: string) =>
  new Intl.NumberFormat('en-LK', { style: 'currency', currency, maximumFractionDigits: 0 }).format(c / 100)

// ---------- what to tell one user ----------
async function alertsFor(db: SupabaseClient, userId: string): Promise<{ key: string; payload: Payload }[]> {
  const { data: profile } = await db.from('profiles').select('*').eq('user_id', userId).maybeSingle()
  if (!profile) return []
  const today = localToday()
  const out: { key: string; payload: Payload }[] = []

  if (profile.notify_budget) {
    const range = periodRange(today, profile.month_start_day)
    const currency: string = profile.default_currency
    const [{ data: budgets }, { data: cats }, { data: accounts }] = await Promise.all([
      db.from('budgets').select('category_id, amount_limit').eq('user_id', userId).is('month', null).eq('currency', currency),
      db.from('categories').select('id, name, parent_id').eq('user_id', userId),
      db.from('accounts').select('id').eq('user_id', userId).eq('currency', currency),
    ])
    if (budgets?.length && accounts?.length) {
      const { data: txs } = await db
        .from('transactions')
        .select('amount, category_id')
        .eq('user_id', userId)
        .eq('type', 'expense')
        .in('account_id', accounts.map((a) => a.id))
        .gte('date', range.from)
        .lte('date', range.to)
      const parentOf = new Map((cats ?? []).map((c) => [c.id, c.parent_id ?? c.id]))
      const nameOf = new Map((cats ?? []).map((c) => [c.id, c.name]))
      const spent = new Map<string, number>()
      for (const t of txs ?? []) {
        if (!t.category_id) continue
        const p = parentOf.get(t.category_id) ?? t.category_id
        spent.set(p, (spent.get(p) ?? 0) + cents(t.amount))
      }
      for (const b of budgets) {
        const limit = cents(b.amount_limit)
        const s = spent.get(b.category_id) ?? 0
        if (limit <= 0) continue
        const name = nameOf.get(b.category_id) ?? 'A category'
        const base = `budget:${b.category_id}:${range.from}`
        if (s >= limit) {
          out.push({
            key: `${base}:100`,
            payload: {
              title: `${name}: budget used up`,
              body: `You've spent ${money(s, currency)} of your ${money(limit, currency)} limit this month.`,
              url: '/budgets',
              tag: base,
            },
          })
        } else if (s >= limit * 0.8) {
          out.push({
            key: `${base}:80`,
            payload: {
              title: `${name}: ${Math.floor((s / limit) * 100)}% of budget`,
              body: `${money(limit - s, currency)} left of ${money(limit, currency)} this month.`,
              url: '/budgets',
              tag: base,
            },
          })
        }
      }
    }
  }

  if (profile.notify_recurring) {
    const tomorrow = addDays(today, 1)
    const { data: due } = await db
      .from('recurring_transactions')
      .select('id, name, amount, next_due_date, account_id')
      .eq('user_id', userId)
      .eq('active', true)
      .eq('auto_create', false)
      .lte('next_due_date', tomorrow)
    const { data: accs } = await db.from('accounts').select('id, currency').eq('user_id', userId)
    const curOf = new Map((accs ?? []).map((a) => [a.id, a.currency]))
    for (const r of due ?? []) {
      const when = r.next_due_date < today ? 'is overdue' : r.next_due_date === today ? 'is due today' : 'is due tomorrow'
      out.push({
        key: `recurring:${r.id}:${r.next_due_date}`,
        payload: {
          title: `${r.name} ${when}`,
          body: `${money(cents(r.amount), curOf.get(r.account_id) ?? 'LKR')} — tap to add or skip it.`,
          url: '/recurring',
          tag: `recurring:${r.id}`,
        },
      })
    }
  }
  return out
}

// ---------- sending ----------
async function sendToUser(admin: SupabaseClient, userId: string, items: { key: string; payload: Payload }[]) {
  if (items.length === 0) return 0
  const { data: subs } = await admin.from('push_subscriptions').select('*').eq('user_id', userId)
  if (!subs?.length) return 0
  const { data: sent } = await admin.from('notification_log').select('key').eq('user_id', userId).in('key', items.map((i) => i.key))
  const already = new Set((sent ?? []).map((s) => s.key))
  const fresh = items.filter((i) => !already.has(i.key))
  let delivered = 0
  for (const item of fresh) {
    let ok = false
    for (const s of subs) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(item.payload), {
          TTL: 6 * 3600,
          urgency: 'normal',
        })
        ok = true
        await admin.from('push_subscriptions').update({ last_used_at: new Date().toISOString() }).eq('id', s.id)
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) await admin.from('push_subscriptions').delete().eq('id', s.id) // expired
        else console.error('push failed', status, (e as Error).message)
      }
    }
    if (ok) {
      delivered++
      await admin.from('notification_log').insert({ user_id: userId, key: item.key })
    }
  }
  return delivered
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const pub = Deno.env.get('VAPID_PUBLIC_KEY')
    const priv = Deno.env.get('VAPID_PRIVATE_KEY')
    if (!pub || !priv) throw new ApiError('not_configured', 'Push notifications are not configured (VAPID keys missing).', 500)
    webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:money-manager@example.com', pub, priv)

    const url = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
    const body = await req.json().catch(() => ({}))
    const mode = body?.mode

    if (mode === 'cron') {
      const secret = req.headers.get('x-cron-secret') ?? ''
      const { data: valid } = await admin.rpc('verify_cron_secret', { p_secret: secret })
      if (!valid) throw new ApiError('unauthorized', 'Bad cron secret.', 401)
      const hour = localHour()
      if (hour < 7 || hour >= 21) return json({ skipped: 'quiet hours' })
      const { data: subs } = await admin.from('push_subscriptions').select('user_id')
      const users = [...new Set((subs ?? []).map((s) => s.user_id))]
      let total = 0
      for (const uid of users) total += await sendToUser(admin, uid, await alertsFor(admin, uid))
      return json({ users: users.length, sent: total })
    }

    // self / test: the caller must be signed in
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) throw new ApiError('unauthorized', 'Please sign in again.', 401)
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    })
    const { data: userData } = await userClient.auth.getUser()
    const user = userData?.user
    if (!user) throw new ApiError('unauthorized', 'Please sign in again.', 401)

    if (mode === 'test') {
      const n = await sendToUser(admin, user.id, [
        {
          key: `test:${Date.now()}`,
          payload: { title: 'Money Manager', body: 'Notifications are working 👍', url: '/settings', tag: 'test' },
        },
      ])
      if (n === 0) throw new ApiError('not_found', 'No device is subscribed yet, or delivery failed. Turn notifications on first.', 404)
      return json({ sent: n })
    }

    const sent = await sendToUser(admin, user.id, await alertsFor(admin, user.id))
    return json({ sent })
  } catch (e) {
    return errorResponse(e)
  }
})
