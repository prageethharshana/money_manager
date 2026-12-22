-- =====================================================================
-- Recurring transactions processing + savings goals.
-- =====================================================================

-- Next occurrence after `d`. Monthly/yearly are counted from the anchor date, so a
-- series starting on the 31st gives 28/29 Feb and then the 31st again (no drift).
create or replace function public.next_occurrence(
  d date, anchor date, freq public.recurrence_frequency, n integer
)
returns date
language sql
immutable
set search_path = ''
as $$
  select case freq
    when 'daily'   then d + n
    when 'weekly'  then d + 7 * n
    when 'monthly' then (anchor + make_interval(months =>
        ((extract(year from d) - extract(year from anchor)) * 12
         + extract(month from d) - extract(month from anchor))::integer + n))::date
    when 'yearly'  then (anchor + make_interval(years =>
        (extract(year from d) - extract(year from anchor))::integer + n))::date
  end
$$;

-- Create the transaction for one recurring item's next due date (or skip it) and advance.
-- SECURITY INVOKER: RLS limits it to the caller's own rows.
create or replace function public.post_recurring(p_id uuid, p_skip boolean default false)
returns date
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r public.recurring_transactions;
begin
  select * into r from public.recurring_transactions where id = p_id for update;
  if not found then
    raise exception 'Recurring item not found';
  end if;
  if not p_skip then
    insert into public.transactions
      (user_id, date, amount, type, category_id, account_id, to_account_id, to_amount, merchant, note, source, recurring_id)
    values
      (r.user_id, r.next_due_date, r.amount, r.type, r.category_id, r.account_id, r.to_account_id, r.to_amount,
       coalesce(r.merchant, r.name), r.note, 'recurring', r.id);
  end if;
  update public.recurring_transactions
    set next_due_date = public.next_occurrence(r.next_due_date, r.start_date, r.frequency, r.interval_count),
        active = case
          when r.end_date is not null
           and public.next_occurrence(r.next_due_date, r.start_date, r.frequency, r.interval_count) > r.end_date
          then false else r.active end
    where id = r.id
    returning next_due_date into r.next_due_date;
  return r.next_due_date;
end;
$$;

-- Auto-create everything that is due (called when the app opens). Returns how many were created.
create or replace function public.process_recurring()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r record;
  created integer := 0;
  guard integer;
begin
  for r in
    select id from public.recurring_transactions
    where user_id = (select auth.uid()) and active and auto_create and next_due_date <= current_date
    for update skip locked
  loop
    guard := 0;
    while guard < 120 and exists (
      select 1 from public.recurring_transactions x
      where x.id = r.id and x.active and x.next_due_date <= current_date
        and (x.end_date is null or x.next_due_date <= x.end_date)
    ) loop
      perform public.post_recurring(r.id, false);
      created := created + 1;
      guard := guard + 1;
    end loop;
  end loop;
  return created;
end;
$$;

revoke execute on function public.post_recurring(uuid, boolean) from public, anon;
revoke execute on function public.process_recurring() from public, anon;
grant execute on function public.next_occurrence(date, date, public.recurrence_frequency, integer) to authenticated;
grant execute on function public.post_recurring(uuid, boolean) to authenticated;
grant execute on function public.process_recurring() to authenticated;

-- ---------- savings goals ----------
create table public.savings_goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 80),
  target_amount numeric(14, 2) not null check (target_amount > 0),
  -- manual progress; ignored when the goal tracks an account's balance
  saved_amount  numeric(14, 2) not null default 0,
  account_id    uuid,
  target_date   date,
  icon          text,
  color         text,
  note          text check (char_length(note) <= 500),
  sort_order    integer not null default 0,
  archived      boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id)
);

create trigger savings_goals_set_updated_at before update on public.savings_goals
  for each row execute function public.set_updated_at();
alter table public.savings_goals enable row level security;
create policy "Own rows: select" on public.savings_goals for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own rows: insert" on public.savings_goals for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own rows: update" on public.savings_goals for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own rows: delete" on public.savings_goals for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.savings_goals to authenticated;
grant all on public.savings_goals to service_role;
