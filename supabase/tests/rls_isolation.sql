-- =====================================================================
-- RLS isolation test. Safe to run on the real project: everything happens
-- inside a transaction that is ROLLED BACK at the end.
-- Run: Supabase dashboard → SQL Editor → paste → Run.
-- Expected last result: "ALL RLS TESTS PASSED". Any failure raises an error.
-- =====================================================================
begin;

-- Two throw-away users (the signup trigger seeds their profile/accounts/categories)
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rls-test-a@example.invalid', '{"display_name":"Test A"}', now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rls-test-b@example.invalid', '{"display_name":"Test B"}', now(), now());

-- ---- act as user A: create a transaction ----
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

do $$
declare
  acc uuid;
  cat uuid;
begin
  if (select count(*) from public.categories) < 20 then
    raise exception 'FAIL: default categories were not seeded for user A';
  end if;
  if (select count(*) from public.accounts) <> 2 then
    raise exception 'FAIL: default accounts were not seeded for user A';
  end if;
  select id into acc from public.accounts where name = 'Cash';
  select id into cat from public.categories where name = 'Food & Groceries';
  insert into public.transactions (amount, type, category_id, account_id, merchant)
  values (1234.50, 'expense', cat, acc, 'Keells');

  if (select balance from public.account_balances where account_id = acc) <> -1234.50 then
    raise exception 'FAIL: account balance view is wrong';
  end if;
end;
$$;

-- ---- act as user B: must not see or touch A's data ----
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);

do $$
declare
  n integer;
  a_account uuid;
  b_account uuid;
begin
  if (select count(*) from public.transactions) <> 0 then raise exception 'FAIL: B can read A''s transactions'; end if;
  if (select count(*) from public.profiles) <> 1 then raise exception 'FAIL: B can read other profiles'; end if;
  if exists (select 1 from public.accounts where user_id <> 'bbbbbbbb-0000-4000-8000-000000000002')
    then raise exception 'FAIL: B can read A''s accounts'; end if;
  if exists (select 1 from public.categories where user_id <> 'bbbbbbbb-0000-4000-8000-000000000002')
    then raise exception 'FAIL: B can read A''s categories'; end if;
  if exists (select 1 from public.account_balances where user_id <> 'bbbbbbbb-0000-4000-8000-000000000002')
    then raise exception 'FAIL: B can read A''s balances'; end if;

  update public.transactions set amount = 1 where true;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: B updated A''s transactions'; end if;

  delete from public.transactions where true;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: B deleted A''s transactions'; end if;

  -- B cannot insert a row owned by A
  begin
    insert into public.transactions (user_id, amount, type, account_id)
    select 'aaaaaaaa-0000-4000-8000-000000000001', 1, 'expense', id from public.accounts limit 1;
    raise exception 'FAIL: B inserted a row as A';
  exception when insufficient_privilege then null; -- expected: RLS violation
  end;

  -- B cannot attach their transaction to A's account (composite FK)
  reset role;
  select id into a_account from public.accounts where user_id = 'aaaaaaaa-0000-4000-8000-000000000001' limit 1;
  set local role authenticated;
  select id into b_account from public.accounts limit 1;
  begin
    insert into public.transactions (amount, type, account_id, to_account_id)
    values (1, 'transfer', b_account, a_account);
    raise exception 'FAIL: B transferred into A''s account';
  exception when foreign_key_violation then null; -- expected
  end;
end;
$$;

-- ---- anonymous (not logged in) sees nothing ----
set local role anon;
do $$
begin
  begin
    perform 1 from public.transactions limit 1;
    raise exception 'FAIL: anon can query transactions';
  exception when insufficient_privilege then null; -- expected: no grant
  end;
end;
$$;

reset role;
select 'ALL RLS TESTS PASSED' as result;
rollback;
