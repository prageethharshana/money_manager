# Money Manager

A personal money manager that installs on your iPhone like an app (PWA).

- **Frontend:** React + Vite + TypeScript + Tailwind, Recharts, TanStack Query, `vite-plugin-pwa`. Hosted on Vercel.
- **Backend:** Supabase (Auth with email + password, Postgres with Row Level Security, a private Storage bucket, Edge Functions, pg_cron).
- **AI import:** screenshots of bank or SMS statements and receipts are read by Google Gemini. This runs **only inside a Supabase Edge Function**; the browser never sees the Gemini key.

Each person who signs up gets their own private data. RLS on every table means one user can never read another user's rows.

---

## What's in it

| Area | Features |
| --- | --- |
| Home | Total balance per currency; this month's income, spent and left; alerts that need attention; Investment and EPF/ETF totals; category breakdown; 12-month trend; top merchants; biggest expenses |
| Activity | Income, expenses and transfers with search, filters, bulk recategorise and delete, grouped by day |
| Budget | Monthly income plan (Investment / EPF-ETF / spending budget) with carry-over, moves between the three buckets, and category limits with 80% / 100% status |
| Import | Upload screenshots → Gemini extracts the transactions → you review them (duplicates are flagged) → save. Saved choices become merchant rules |
| Investments | Holdings, money allocated in and out, returns (recorded as income) |
| Recurring | Salary, rent, subscriptions. Items set to "add automatically" are created when the app opens; the others remind you |
| Goals | Savings targets with progress |
| Settings | Profile, default currency (LKR / USD), month start day, theme, notifications, CSV export, sign out |
| Offline | The app shell is cached by the service worker. Your last data is saved on the device, so the app opens and shows it without a connection |
| Notifications | Web Push for budget limits and recurring reminders (checked every 30 min, 7am–9pm Sri Lanka time), plus in-app alerts on Home |

Money is stored as `numeric(14,2)` in Postgres and calculated in integer cents in the browser, never as floating point.

---

## Project layout

```
src/
  app/            App, router (pages load on demand), layout (shell, bottom nav)
  components/     Shared UI (ui/ = buttons, fields, sheets, cards, meter…)
  features/       One folder per feature: auth, accounts, categories, transactions,
                  budgets, plan, dashboard, investments, import, rules, recurring,
                  goals, notifications, settings
  lib/            supabase client, query client and cache, money and date helpers, CSV
  types/          database.ts (generated from the Supabase schema)
  sw.ts           Service worker (precache, offline navigation, push)
supabase/
  migrations/     Schema, RLS, grants, functions, storage, cron (apply in order)
  functions/      parse-transactions (Gemini), send-notifications (Web Push),
                  cleanup-imports (deletes screenshots after 30 days)
  tests/          rls_isolation.sql: proves users can't see each other's data
```

---

## 1. Prerequisites

- Node.js 20+ and npm
- A Supabase project (the free plan is fine)
- A Google Gemini API key from https://aistudio.google.com/apikey
- A Vercel account (for hosting)

The Supabase CLI is installed as a dev dependency. Run it with `npx supabase …`; Docker is not needed.

## 2. Install and configure

```bash
npm install
cp .env.example .env.local
```

Fill in `.env.local`:

| Variable | Where to find it | Secret? |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API → Project URL | No |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Project Settings → API Keys → **publishable / anon** key | No (protected by RLS) |
| `VITE_VAPID_PUBLIC_KEY` | Created in step 5 | No |

> ⚠️ Only these public values go in the frontend. **Never** put the `service_role` / secret key, the Gemini key or the VAPID private key in `.env.local` or in any file under `src/`. They live in Supabase secrets.

## 3. Set up the database

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>     # the ref is the subdomain of your Supabase URL
npx supabase db push                                    # applies everything in supabase/migrations
```

> **If you use a different Supabase project:** edit the project URL in `supabase/migrations/20261221000010_notifications.sql` (the `cron.schedule` call) before pushing.

Then regenerate the TypeScript types whenever the schema changes:

```bash
npx supabase gen types typescript --remote --schema public > src/types/database.ts
```

**Check user isolation (optional but recommended).** Open `supabase/tests/rls_isolation.sql`, paste it into the Supabase SQL editor and run it. It creates two test users inside a transaction, checks that neither can read or change the other's rows, and rolls everything back.

## 4. Auth settings (Supabase dashboard)

Authentication → Sign In / Providers → **Email**:
- Email + password on. Set the **minimum password length to 8**.
- "Confirm email" can stay on; the confirmation link returns to the app.

Authentication → **URL Configuration**:
- **Site URL:** your Vercel URL, e.g. `https://money-manager-xyz.vercel.app`
- **Redirect URLs:** add `https://money-manager-xyz.vercel.app/**` and `http://localhost:5173/**`

After you (and anyone else) have created an account, you can turn **"Allow new users to sign up"** off so nobody else can register.

## 5. Edge Functions and secrets

### Gemini (AI import)

```bash
npx supabase secrets set GEMINI_API_KEY=your-gemini-key
# optional: choose the model (default gemini-3.8-flash, falling back to gemini-3.6-flash)
npx supabase secrets set GEMINI_MODEL=gemini-3.8-flash

npx supabase functions deploy parse-transactions
```

Type the key into your own terminal. Don't paste it into chats or commit it. `npx supabase secrets list` shows which secrets exist (as hashes only).

The function checks the user's login, downloads the screenshot from the private `imports` bucket, sends it to Gemini with your category list, **validates every row** (dates, amounts, types, category IDs; bad rows are dropped or fixed), applies your merchant rules and returns the result. Nothing is saved until you confirm on the review screen.

### Push notifications

Generate a VAPID key pair once:

```bash
npx web-push generate-vapid-keys
```

Store both keys as Supabase secrets. Put the **public** key in your env as well:

```bash
npx supabase secrets set VAPID_PUBLIC_KEY=<public> VAPID_PRIVATE_KEY=<private> VAPID_SUBJECT=mailto:you@example.com
# optional, default Asia/Colombo: used for "due today" and quiet hours
npx supabase secrets set APP_TIMEZONE=Asia/Colombo

npx supabase functions deploy send-notifications
npx supabase functions deploy cleanup-imports      # deletes import screenshots after 30 days
```

`supabase/config.jsonc` deploys `send-notifications` and `cleanup-imports` with `verify_jwt = false`, because pg_cron calls it without a user token. The function itself checks either a random secret stored in Supabase Vault (created by the migration) or the signed-in user's token.

If you change the VAPID keys, existing devices must turn notifications off and on again.

## 6. Run locally

```bash
npm run dev               # http://localhost:5173
npm run dev -- --host     # also reachable from your phone on the same Wi-Fi
```

The service worker (offline mode and push) only runs in a production build:

```bash
npm run build && npm run preview     # http://localhost:4173
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | TypeScript only |
| `npm run icons` | Regenerate app icons from `public/logo.svg` |
| `npm run db:push` | Apply migrations to the linked project |
| `npm run db:types` | Regenerate `src/types/database.ts` |

## 7. Deploy the frontend to Vercel

1. Put this folder in a GitHub repository and import it in Vercel, or run `npx vercel` from this folder.
2. Vercel detects Vite. `vercel.json` already contains the SPA rewrites and the no-cache header for `sw.js`.
3. Project → Settings → **Environment Variables**: add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_VAPID_PUBLIC_KEY` for Production (and Preview if you use it).
4. Deploy, then put the URL into Supabase **Site URL** and **Redirect URLs** (step 4).

When you deploy a new version, open apps show a "New version available → Update" banner.

## 8. Install on iPhone

1. Open your Vercel URL in **Safari** (it must be Safari).
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Open **Money Manager** from the Home Screen. It runs full-screen, like an app.
4. For notifications (iOS 16.4 or later): in the installed app go to **Settings → Notifications → Push on this device** and tap **Allow**. Use "Send a test notification" to check that it works.

Notifications only work from the Home Screen app, not from a Safari tab. Android/Chrome and desktop browsers work from the browser too.

---

## How the money model works

- **Income plan (Budget tab → Edit plan):** each month, income (recorded income, or a figure you type in) is split into **Investment**, **EPF/ETF** and the **Monthly budget**. The budget defaults to what's left. Investment and EPF/ETF are savings, not expenses.
- **Carry-over:** whatever is left of the monthly budget (or overspent) carries into next month.
- **Moves:** move money between the three buckets at any time, in any direction.
- **Investments:** money in the Investment bucket is allocated to individual holdings. Returns on a holding are recorded as income for that month.
- **Months** start on the day you set in Settings (e.g. the 25th for salary day).
- **Currencies:** each account is LKR or USD. Budgets and charts use your default currency's accounts.

## Security notes

- RLS is enabled on every table, and every policy is scoped to `auth.uid()`. Composite foreign keys stop a row from pointing at another user's account or category.
- Screenshots go to a **private** bucket under `imports/<user-id>/…`; storage policies only allow that user's folder. They are **deleted automatically after 30 days** by the `cleanup-imports` function, which runs daily at 02:00 Sri Lanka time. The transactions created from them stay.
- Gemini, VAPID private and service-role keys exist only as Edge Function secrets.
- CSV export guards against spreadsheet formula injection.
- Signing out clears all cached data on the device.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Import says "AI import is not set up yet" | `npx supabase secrets set GEMINI_API_KEY=…` then redeploy `parse-transactions` |
| Import says "The AI usage limit has been reached" | Gemini free-tier limit; wait a minute and try again |
| "Push isn't set up for this build" | `VITE_VAPID_PUBLIC_KEY` is missing in Vercel env vars; add it and redeploy |
| "Service worker is not running" | Push needs the production build (Vercel or `npm run preview`), not `npm run dev` |
| Confirmation email link opens localhost | Set the Supabase Site URL to your Vercel URL |
| "permission denied for table …" | Run `npx supabase db push`; migration `…04_grants` adds the table grants |
