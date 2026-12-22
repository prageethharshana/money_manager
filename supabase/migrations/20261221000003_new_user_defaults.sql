-- =====================================================================
-- Defaults for every new user: profile, two accounts, editable categories.
-- Runs from a trigger on auth.users, so it uses SECURITY DEFINER with an
-- empty search_path (all names fully qualified).
-- =====================================================================

create or replace function public.seed_default_categories(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent uuid;
begin
  -- name, type, icon (lucide icon name), colour, sort order
  insert into public.categories (user_id, name, type, icon, color, sort_order) values
    (p_user_id, 'Food & Groceries',   'expense', 'shopping-basket', '#22c55e', 10),
    (p_user_id, 'Dining Out',         'expense', 'utensils',        '#f97316', 20),
    (p_user_id, 'Transport',          'expense', 'car',             '#3b82f6', 30),
    (p_user_id, 'Bills & Utilities',  'expense', 'receipt',         '#eab308', 40),
    (p_user_id, 'Rent',               'expense', 'house',           '#8b5cf6', 50),
    (p_user_id, 'Shopping',           'expense', 'shopping-bag',    '#ec4899', 60),
    (p_user_id, 'Health',             'expense', 'heart-pulse',     '#ef4444', 70),
    (p_user_id, 'Education',          'expense', 'graduation-cap',  '#06b6d4', 80),
    (p_user_id, 'Entertainment',      'expense', 'clapperboard',    '#a855f7', 90),
    (p_user_id, 'Personal Care',      'expense', 'sparkles',        '#f472b6', 100),
    (p_user_id, 'Travel',             'expense', 'plane',           '#0ea5e9', 110),
    (p_user_id, 'Gifts & Donations',  'expense', 'gift',            '#f43f5e', 120),
    (p_user_id, 'Fees & Charges',     'expense', 'landmark',        '#64748b', 130),
    (p_user_id, 'Other',              'expense', 'circle-ellipsis', '#94a3b8', 999),
    (p_user_id, 'Salary',             'income',  'briefcase',       '#10b981', 10),
    (p_user_id, 'Freelance',          'income',  'laptop',          '#14b8a6', 20),
    (p_user_id, 'Business',           'income',  'store',           '#22c55e', 30),
    (p_user_id, 'Interest',           'income',  'percent',         '#84cc16', 40),
    (p_user_id, 'Gifts',              'income',  'gift',            '#f59e0b', 50),
    (p_user_id, 'Refunds',            'income',  'undo-2',          '#38bdf8', 60),
    (p_user_id, 'Other Income',       'income',  'circle-ellipsis', '#94a3b8', 999);

  -- A few sub-categories to start with
  select id into v_parent from public.categories
    where user_id = p_user_id and name = 'Bills & Utilities' and parent_id is null;
  insert into public.categories (user_id, name, type, icon, color, parent_id, sort_order) values
    (p_user_id, 'Electricity',        'expense', 'zap',        '#eab308', v_parent, 10),
    (p_user_id, 'Water',              'expense', 'droplet',    '#eab308', v_parent, 20),
    (p_user_id, 'Mobile & Internet',  'expense', 'wifi',       '#eab308', v_parent, 30);

  select id into v_parent from public.categories
    where user_id = p_user_id and name = 'Transport' and parent_id is null;
  insert into public.categories (user_id, name, type, icon, color, parent_id, sort_order) values
    (p_user_id, 'Fuel',               'expense', 'fuel',       '#3b82f6', v_parent, 10),
    (p_user_id, 'Taxi & Ride-hailing','expense', 'car-taxi-front', '#3b82f6', v_parent, 20),
    (p_user_id, 'Public Transport',   'expense', 'bus',        '#3b82f6', v_parent, 30);
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name)
  values (new.id, nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''));

  insert into public.accounts (user_id, name, type, currency, icon, color, sort_order) values
    (new.id, 'Cash', 'cash', 'LKR', 'wallet',   '#22c55e', 10),
    (new.id, 'Bank', 'bank', 'LKR', 'landmark', '#3b82f6', 20);

  perform public.seed_default_categories(new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- These are internal: not callable through the API.
revoke execute on function public.seed_default_categories(uuid) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Back-fill anyone who signed up before this migration ran.
do $$
declare
  u record;
begin
  for u in select id, raw_user_meta_data from auth.users
           where id not in (select user_id from public.profiles)
  loop
    insert into public.profiles (user_id, display_name)
    values (u.id, nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''));
    insert into public.accounts (user_id, name, type, currency, icon, color, sort_order) values
      (u.id, 'Cash', 'cash', 'LKR', 'wallet',   '#22c55e', 10),
      (u.id, 'Bank', 'bank', 'LKR', 'landmark', '#3b82f6', 20);
    perform public.seed_default_categories(u.id);
  end loop;
end;
$$;
