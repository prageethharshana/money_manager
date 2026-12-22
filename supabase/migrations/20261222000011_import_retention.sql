-- =====================================================================
-- Import screenshots are kept for 30 days, then deleted.
-- A daily cron job calls the cleanup-imports Edge Function, which removes
-- the files through the Storage API (direct deletes from storage tables
-- are not allowed) and clears import_batches.storage_path.
-- =====================================================================

alter table public.import_batches alter column storage_path drop not null;

-- Paths of screenshots older than p_days (service role only).
create or replace function public.expired_import_objects(p_days integer default 30, p_limit integer default 1000)
returns table (name text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'imports'
    and o.created_at < now() - make_interval(days => p_days)
  order by o.created_at
  limit p_limit
$$;
revoke execute on function public.expired_import_objects(integer, integer) from public, anon, authenticated;
grant execute on function public.expired_import_objects(integer, integer) to service_role;

-- Every day at 20:30 UTC = 02:00 in Sri Lanka.
select cron.schedule(
  'money-manager-cleanup-imports',
  '30 20 * * *',
  $$
  select net.http_post(
    url := 'https://ccveughkvumxctaehhgn.supabase.co/functions/v1/cleanup-imports',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notifications_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  )
  $$
);
