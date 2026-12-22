-- =====================================================================
-- Investments: the monthly plan's "Investment" money is allocated into
-- individual holdings (unit trust, FD, shares…). Returns are recorded as
-- income transactions linked to a holding, so they count as that month's income.
-- =====================================================================

create type public.investment_kind as enum
  ('unit_trust', 'stocks', 'fixed_deposit', 'treasury', 'gold', 'crypto', 'property', 'other');

create table public.investments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 80),
  kind           public.investment_kind not null default 'other',
  -- amount already invested before using the app (not taken from any monthly plan)
  opening_amount numeric(14, 2) not null default 0 check (opening_amount >= 0),
  color          text,
  note           text check (char_length(note) <= 500),
  sort_order     integer not null default 0,
  archived       boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);

-- Positive = money put into the holding from the investment pool; negative = withdrawn back.
create table public.investment_allocations (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  investment_id uuid not null,
  date          date not null default current_date,
  amount        numeric(14, 2) not null check (amount <> 0),
  note          text check (char_length(note) <= 300),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  foreign key (investment_id, user_id) references public.investments (id, user_id) on delete cascade
);
create index investment_allocations_user_inv_idx on public.investment_allocations (user_id, investment_id, date desc);

-- Returns are ordinary income transactions that point at a holding.
alter table public.transactions add column investment_id uuid;
alter table public.transactions
  add constraint transactions_investment_fk foreign key (investment_id, user_id)
  references public.investments (id, user_id) on delete set null (investment_id);
alter table public.transactions
  add constraint transactions_investment_income_only check (investment_id is null or type = 'income');
create index transactions_investment_idx on public.transactions (user_id, investment_id) where investment_id is not null;

-- updated_at, RLS, grants
create trigger investments_set_updated_at before update on public.investments
  for each row execute function public.set_updated_at();
create trigger investment_allocations_set_updated_at before update on public.investment_allocations
  for each row execute function public.set_updated_at();

do $$
declare
  t text;
begin
  foreach t in array array['investments', 'investment_allocations']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Own rows: select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "Own rows: insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "Own rows: update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "Own rows: delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end;
$$;

-- "Investment Returns" income category: for every existing user, and for new users via the seed.
insert into public.categories (user_id, name, type, icon, color, sort_order)
select p.user_id, 'Investment Returns', 'income', 'trending-up', '#257de0', 45
from public.profiles p
where not exists (
  select 1 from public.categories c
  where c.user_id = p.user_id and c.type = 'income' and c.parent_id is null and c.name = 'Investment Returns'
);

create or replace function public.seed_investment_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.categories (user_id, name, type, icon, color, sort_order)
  values (new.user_id, 'Investment Returns', 'income', 'trending-up', '#257de0', 45)
  on conflict do nothing;
  return new;
end;
$$;
revoke execute on function public.seed_investment_category() from public, anon, authenticated;

-- profiles are created at sign-up after the default categories are seeded
create trigger profiles_seed_investment_category after insert on public.profiles
  for each row execute function public.seed_investment_category();
