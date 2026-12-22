-- =====================================================================
-- Table privileges. Newer Supabase projects do not auto-grant new tables to
-- the API roles, so grant explicitly. RLS policies still decide WHICH rows
-- each user sees; these grants only allow the operations at all.
-- anon (not signed in) gets nothing.
-- =====================================================================

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on
  public.profiles,
  public.accounts,
  public.categories,
  public.import_batches,
  public.recurring_transactions,
  public.transactions,
  public.budgets,
  public.merchant_rules
to authenticated;

-- Profiles are created by the signup trigger and removed with the auth user.
revoke insert, delete on public.profiles from authenticated;

grant select on public.account_balances to authenticated;

-- Edge Functions (Phase 5) use service_role server-side only.
grant all on all tables in schema public to service_role;
