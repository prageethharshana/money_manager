-- =====================================================================
-- Monthly plan: each budget period's income is split into
--   Investment  +  EPF/ETF  +  Monthly (spending) budget.
-- Investment and EPF/ETF are NOT expenses — they are tracked as running totals.
-- Leftover (or deficit) of the spending budget carries into the next period;
-- the carry-over chain is computed in the app from these rows + period totals.
-- =====================================================================

create table public.monthly_plans (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- first day of the budget period (honours profiles.month_start_day)
  period_start      date not null,
  -- NULL = use the income transactions recorded in the period
  income_override   numeric(14, 2) check (income_override >= 0),
  investment_amount numeric(14, 2) not null default 0 check (investment_amount >= 0),
  epf_etf_amount    numeric(14, 2) not null default 0 check (epf_etf_amount >= 0),
  -- NULL = whatever is left: income − investment − EPF/ETF
  budget_override   numeric(14, 2) check (budget_override >= 0),
  -- NULL = carried over from the previous period; set it for your first month
  carry_in_override numeric(14, 2),
  note              text check (char_length(note) <= 500),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (user_id, period_start)
);

create trigger monthly_plans_set_updated_at before update on public.monthly_plans
  for each row execute function public.set_updated_at();

alter table public.monthly_plans enable row level security;
create policy "Own rows: select" on public.monthly_plans for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own rows: insert" on public.monthly_plans for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own rows: update" on public.monthly_plans for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own rows: delete" on public.monthly_plans for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.monthly_plans to authenticated;
grant all on public.monthly_plans to service_role;

-- ---------- reporting functions (SECURITY INVOKER: they see only the caller's rows) ----------

-- First day of the budget period containing d, for a month start day of 1–28.
create or replace function public.period_start_of(d date, start_day integer)
returns date
language sql
immutable
set search_path = ''
as $$
  select (date_trunc('month', (d - (start_day - 1))::timestamp) + (start_day - 1) * interval '1 day')::date
$$;

-- Income and expense per budget period, for accounts in one currency.
create or replace function public.period_summaries(p_currency text, p_start_day integer, p_from date default null)
returns table (period_start date, income numeric, expense numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    public.period_start_of(t.date, p_start_day) as period_start,
    coalesce(sum(t.amount) filter (where t.type = 'income'), 0)  as income,
    coalesce(sum(t.amount) filter (where t.type = 'expense'), 0) as expense
  from public.transactions t
  join public.accounts a on a.id = t.account_id
  where a.currency = p_currency
    and t.type <> 'transfer'
    and (p_from is null or t.date >= p_from)
  group by 1
  order by 1
$$;

-- Expense totals per category in a date range (NULL category_id = uncategorised).
create or replace function public.category_spending(p_currency text, p_from date, p_to date)
returns table (category_id uuid, total numeric, tx_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select t.category_id, sum(t.amount), count(*)
  from public.transactions t
  join public.accounts a on a.id = t.account_id
  where a.currency = p_currency and t.type = 'expense' and t.date between p_from and p_to
  group by t.category_id
  order by 2 desc
$$;

-- Top merchants by expense in a date range.
create or replace function public.merchant_spending(p_currency text, p_from date, p_to date, p_limit integer default 5)
returns table (merchant text, total numeric, tx_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(nullif(trim(t.merchant), ''), nullif(trim(t.description), ''), 'Unknown') as merchant,
         sum(t.amount), count(*)
  from public.transactions t
  join public.accounts a on a.id = t.account_id
  where a.currency = p_currency and t.type = 'expense' and t.date between p_from and p_to
  group by 1
  order by 2 desc
  limit greatest(1, least(p_limit, 50))
$$;

revoke execute on function public.period_summaries(text, integer, date) from public, anon;
revoke execute on function public.category_spending(text, date, date) from public, anon;
revoke execute on function public.merchant_spending(text, date, date, integer) from public, anon;
grant execute on function public.period_start_of(date, integer) to authenticated;
grant execute on function public.period_summaries(text, integer, date) to authenticated;
grant execute on function public.category_spending(text, date, date) to authenticated;
grant execute on function public.merchant_spending(text, date, date, integer) to authenticated;
