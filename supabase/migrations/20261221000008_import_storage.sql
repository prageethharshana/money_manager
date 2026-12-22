-- =====================================================================
-- AI import: private bucket for uploaded screenshots.
-- Files live under "<user id>/<file>", and each user can only touch their own folder.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('imports', 'imports', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "imports: read own" on storage.objects for select to authenticated
  using (bucket_id = 'imports' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "imports: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'imports' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "imports: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'imports' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Merchant rules are matched case-insensitively; keep patterns normalised.
create or replace function public.normalise_rule_pattern()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.pattern := lower(regexp_replace(trim(new.pattern), '\s+', ' ', 'g'));
  return new;
end;
$$;
create trigger merchant_rules_normalise before insert or update of pattern on public.merchant_rules
  for each row execute function public.normalise_rule_pattern();
