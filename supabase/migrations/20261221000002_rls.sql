-- =====================================================================
-- Row Level Security: every table is private to its owner.
-- Only the `authenticated` role gets policies; `anon` sees nothing.
-- (select auth.uid()) is wrapped in a sub-select so Postgres evaluates it once per query.
-- =====================================================================

do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'accounts', 'categories', 'import_batches', 'recurring_transactions',
                           'transactions', 'budgets', 'merchant_rules']
  loop
    execute format('alter table public.%I enable row level security', t);

    execute format(
      'create policy "Own rows: select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "Own rows: insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "Own rows: update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    -- profiles are deleted only together with the auth user
    if t <> 'profiles' then
      execute format(
        'create policy "Own rows: delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
    end if;

    execute format('revoke all on public.%I from anon', t);
  end loop;
end;
$$;

revoke all on public.account_balances from anon;
