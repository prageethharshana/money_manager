-- =====================================================================
-- Money Manager — core schema
-- Every table carries user_id (defaults to the caller's auth.uid()).
-- Money is numeric(14,2): never floating point.
-- Foreign keys between user-owned rows are composite (id, user_id) so a row
-- can never point at another user's account / category, even by mistake.
-- =====================================================================

-- ---------- Enums ----------
create type public.category_type as enum ('income', 'expense');
create type public.transaction_type as enum ('income', 'expense', 'transfer');
create type public.account_type as enum ('cash', 'bank', 'credit_card', 'savings', 'wallet', 'other');
create type public.transaction_source as enum ('manual', 'ai_import', 'recurring');
create type public.import_status as enum ('uploaded', 'processing', 'parsed', 'completed', 'failed');
create type public.recurrence_frequency as enum ('daily', 'weekly', 'monthly', 'yearly');

-- Supported currencies. Extend this check (and src/lib/money.ts) to add more.
create domain public.currency_code as text check (value in ('LKR', 'USD'));

-- ---------- updated_at helper ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------- profiles ----------
create table public.profiles (
  user_id          uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  display_name     text check (char_length(display_name) <= 80),
  default_currency public.currency_code not null default 'LKR',
  month_start_day  smallint not null default 1 check (month_start_day between 1 and 28),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------- accounts ----------
create table public.accounts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 60),
  type            public.account_type not null default 'bank',
  currency        public.currency_code not null default 'LKR',
  opening_balance numeric(14, 2) not null default 0,
  icon            text,
  color           text,
  sort_order      integer not null default 0,
  archived        boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);

-- ---------- categories ----------
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  type       public.category_type not null,
  icon       text,
  color      text,
  parent_id  uuid,
  sort_order integer not null default 0,
  archived   boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique nulls not distinct (user_id, type, parent_id, name),
  check (parent_id is null or parent_id <> id),
  foreign key (parent_id, user_id) references public.categories (id, user_id) on delete set null (parent_id)
);

-- Sub-categories: one level deep, same type as the parent.
create or replace function public.check_category_parent()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parent record;
begin
  if new.parent_id is null then
    return new;
  end if;
  select type, parent_id into parent from public.categories where id = new.parent_id;
  if parent.parent_id is not null then
    raise exception 'Sub-categories can only be one level deep';
  end if;
  if parent.type <> new.type then
    raise exception 'A sub-category must have the same type (income/expense) as its parent';
  end if;
  if exists (select 1 from public.categories where parent_id = new.id) then
    raise exception 'A category that has sub-categories cannot itself become a sub-category';
  end if;
  return new;
end;
$$;

-- ---------- import_batches ----------
create table public.import_batches (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  storage_path      text not null,
  status            public.import_status not null default 'uploaded',
  raw_response      jsonb,
  error             text,
  transaction_count integer,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (id, user_id)
);

-- ---------- recurring_transactions ----------
create table public.recurring_transactions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 80),
  type           public.transaction_type not null,
  amount         numeric(14, 2) not null check (amount > 0),
  to_amount      numeric(14, 2) check (to_amount > 0),
  category_id    uuid,
  account_id     uuid not null,
  to_account_id  uuid,
  merchant       text,
  note           text,
  frequency      public.recurrence_frequency not null default 'monthly',
  interval_count smallint not null default 1 check (interval_count between 1 and 365),
  start_date     date not null default current_date,
  next_due_date  date not null default current_date,
  end_date       date check (end_date is null or end_date >= start_date),
  auto_create    boolean not null default false,
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade,
  foreign key (to_account_id, user_id) references public.accounts (id, user_id) on delete cascade,
  check (
    (type = 'transfer' and to_account_id is not null and to_account_id <> account_id and category_id is null)
    or (type <> 'transfer' and to_account_id is null and to_amount is null)
  )
);

-- ---------- transactions ----------
-- Transfers are a single row: amount leaves account_id, to_amount (or amount, when
-- both accounts share a currency) arrives in to_account_id.
create table public.transactions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date             date not null default current_date,
  amount           numeric(14, 2) not null check (amount > 0),
  type             public.transaction_type not null,
  category_id      uuid,
  account_id       uuid not null,
  to_account_id    uuid,
  to_amount        numeric(14, 2) check (to_amount > 0),
  merchant         text check (char_length(merchant) <= 120),
  description      text check (char_length(description) <= 300),
  note             text check (char_length(note) <= 1000),
  source           public.transaction_source not null default 'manual',
  import_batch_id  uuid,
  recurring_id     uuid,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete restrict,
  foreign key (to_account_id, user_id) references public.accounts (id, user_id) on delete restrict,
  foreign key (import_batch_id, user_id) references public.import_batches (id, user_id) on delete set null (import_batch_id),
  foreign key (recurring_id, user_id) references public.recurring_transactions (id, user_id) on delete set null (recurring_id),
  check (
    (type = 'transfer' and to_account_id is not null and to_account_id <> account_id and category_id is null)
    or (type <> 'transfer' and to_account_id is null and to_amount is null)
  )
);

create index transactions_user_date_idx on public.transactions (user_id, date desc, created_at desc);
create index transactions_user_category_idx on public.transactions (user_id, category_id);
create index transactions_user_account_idx on public.transactions (user_id, account_id);
create index transactions_user_to_account_idx on public.transactions (user_id, to_account_id) where to_account_id is not null;
create index transactions_import_batch_idx on public.transactions (import_batch_id) where import_batch_id is not null;

-- Income/expense category must match the transaction type.
create or replace function public.check_transaction_category()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  cat_type public.category_type;
begin
  if new.category_id is null or new.type = 'transfer' then
    return new;
  end if;
  select type into cat_type from public.categories where id = new.category_id;
  if cat_type::text <> new.type::text then
    raise exception 'Category type (%) does not match transaction type (%)', cat_type, new.type;
  end if;
  return new;
end;
$$;

-- ---------- budgets ----------
-- month = first day of the budget period; NULL month = default limit for every month.
create table public.budgets (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id  uuid not null,
  month        date check (month is null or extract(day from month) between 1 and 28),
  amount_limit numeric(14, 2) not null check (amount_limit > 0),
  currency     public.currency_code not null default 'LKR',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade,
  unique nulls not distinct (user_id, category_id, month, currency)
);

-- ---------- merchant_rules ----------
-- "When merchant/description matches pattern → use this category". Learned from corrections.
create table public.merchant_rules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pattern     text not null check (char_length(pattern) between 2 and 120),
  match_type  text not null default 'contains' check (match_type in ('exact', 'contains')),
  category_id uuid not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade,
  unique (user_id, pattern)
);

-- ---------- triggers ----------
create trigger categories_check_parent before insert or update of parent_id, type on public.categories
  for each row execute function public.check_category_parent();
create trigger transactions_check_category before insert or update of category_id, type on public.transactions
  for each row execute function public.check_transaction_category();

do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'accounts', 'categories', 'import_batches', 'recurring_transactions',
                           'transactions', 'budgets', 'merchant_rules']
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;
end;
$$;

-- ---------- account balances view ----------
-- security_invoker: the view runs with the caller's RLS, so users only see their own accounts.
create view public.account_balances
with (security_invoker = true)
as
select
  a.id as account_id,
  a.user_id,
  a.name,
  a.currency,
  (a.opening_balance
    + coalesce(sum(t.amount) filter (where t.type = 'income' and t.account_id = a.id), 0)
    - coalesce(sum(t.amount) filter (where t.type = 'expense' and t.account_id = a.id), 0)
    - coalesce(sum(t.amount) filter (where t.type = 'transfer' and t.account_id = a.id), 0)
    + coalesce(sum(coalesce(t.to_amount, t.amount)) filter (where t.type = 'transfer' and t.to_account_id = a.id), 0)
  )::numeric(14, 2) as balance
from public.accounts a
left join public.transactions t
  on t.user_id = a.user_id and (t.account_id = a.id or t.to_account_id = a.id)
group by a.id;
