-- =====================================================================
-- Moves between the three parts of the income split at any time:
-- Investment <-> EPF/ETF <-> Monthly budget. The move counts in the budget
-- period that contains its date.
-- =====================================================================

create type public.money_bucket as enum ('investment', 'epf_etf', 'budget');

create table public.bucket_moves (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date        date not null default current_date,
  from_bucket public.money_bucket not null,
  to_bucket   public.money_bucket not null,
  amount      numeric(14, 2) not null check (amount > 0),
  note        text check (char_length(note) <= 300),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (from_bucket <> to_bucket)
);
create index bucket_moves_user_date_idx on public.bucket_moves (user_id, date);

create trigger bucket_moves_set_updated_at before update on public.bucket_moves
  for each row execute function public.set_updated_at();

alter table public.bucket_moves enable row level security;
create policy "Own rows: select" on public.bucket_moves for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own rows: insert" on public.bucket_moves for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own rows: update" on public.bucket_moves for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own rows: delete" on public.bucket_moves for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.bucket_moves to authenticated;
grant all on public.bucket_moves to service_role;
