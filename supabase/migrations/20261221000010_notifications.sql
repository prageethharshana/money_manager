-- =====================================================================
-- Web Push notifications: subscriptions, de-duplication log, preferences,
-- and a cron job that asks the send-notifications Edge Function to check
-- budgets and recurring reminders every 30 minutes.
-- =====================================================================

alter table public.profiles
  add column notify_budget boolean not null default true,
  add column notify_recurring boolean not null default true;

create table public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint     text not null unique check (endpoint like 'https://%'),
  p256dh       text not null,
  auth         text not null,
  user_agent   text,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);

-- One row per alert already sent, e.g. 'budget:<category>:<period>:80'
create table public.notification_log (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  key        text not null,
  created_at timestamptz not null default now(),
  unique (user_id, key)
);

alter table public.push_subscriptions enable row level security;
alter table public.notification_log enable row level security;
create policy "Own rows: select" on public.push_subscriptions for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own rows: insert" on public.push_subscriptions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own rows: update" on public.push_subscriptions for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own rows: delete" on public.push_subscriptions for delete to authenticated using ((select auth.uid()) = user_id);
create policy "Own rows: select" on public.notification_log for select to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select on public.notification_log to authenticated;
grant all on public.push_subscriptions, public.notification_log to service_role;

-- ---------- cron → Edge Function ----------
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Random shared secret, generated inside the database (never in source control).
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'notifications_cron_secret')
where not exists (select 1 from vault.secrets where name = 'notifications_cron_secret');

-- The Edge Function checks the header it receives with this (service role only).
create or replace function public.verify_cron_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'notifications_cron_secret' and decrypted_secret = p_secret
  )
$$;
revoke execute on function public.verify_cron_secret(text) from public, anon, authenticated;
grant execute on function public.verify_cron_secret(text) to service_role;

select cron.schedule(
  'money-manager-notifications',
  '*/30 * * * *',
  $$
  select net.http_post(
    url := 'https://ccveughkvumxctaehhgn.supabase.co/functions/v1/send-notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notifications_cron_secret')
    ),
    body := '{"mode":"cron"}'::jsonb,
    timeout_milliseconds := 30000
  )
  $$
);
