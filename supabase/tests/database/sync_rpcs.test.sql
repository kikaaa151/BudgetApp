begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

set local timezone = 'UTC';

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@test.local', '', '{}', '{}', now(), now()),
  ('bbbbbbbb-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@test.local', '', '{}', '{}', now(), now());

-- user B
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000000', 'role', 'authenticated')::text, true);

insert into public.profiles (payday) values (20);
insert into public.categories (id, key, name, priority) values ('bbbbbbbb-0000-0000-0000-000000000001', 'food', 'Food', 'high');
insert into public.expenses (id, amount_cents, description, category_id, spent_on)
values ('bbbbbbbb-0000-0000-0000-000000000006', 700, 'Coffee', 'bbbbbbbb-0000-0000-0000-000000000001', '2026-12-01');

-- user A: data that will be replaced
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-0000-0000-000000000000', 'role', 'authenticated')::text, true);

insert into public.profiles (payday) values (15);
insert into public.categories (id, key, name, priority) values ('aaaaaaaa-0000-0000-0000-000000000001', 'food', 'Food', 'high');
insert into public.accounts (id, name, kind, balance_cents) values ('aaaaaaaa-0000-0000-0000-000000000020', 'Old bank', 'bank', 1);
insert into public.expenses (id, amount_cents, description, category_id, spent_on)
values ('aaaaaaaa-0000-0000-0000-000000000006', 1200, 'Old lunch', 'aaaaaaaa-0000-0000-0000-000000000001', '2026-11-10');

select is(
  (select count(*) from public.categories) + (select count(*) from public.accounts) + (select count(*) from public.expenses),
  3::bigint,
  'A starts with 3 rows'
);

-- Every row (and the profile) tries to smuggle user_id of B.
select set_config('test.payload', $json$
{
  "profile": { "user_id": "bbbbbbbb-0000-0000-0000-000000000000", "payday": 10, "savings_pct": 15, "windfall_savings_pct": 50,
               "onboarding_done": true, "language": "en", "created_at": "2026-11-01T00:00:00Z", "updated_at": "2026-12-01T00:00:00Z" },
  "accounts": [
    { "id": "aaaaaaaa-1111-0000-0000-000000000120", "user_id": "bbbbbbbb-0000-0000-0000-000000000000", "name": "Bank", "kind": "bank",
      "balance_cents": 50000, "as_of": "2026-12-01T08:00:00Z", "created_at": "2026-12-01T08:00:00Z", "updated_at": "2026-12-01T08:00:00Z" }
  ],
  "categories": [
    { "id": "aaaaaaaa-1111-0000-0000-000000000101", "user_id": "bbbbbbbb-0000-0000-0000-000000000000", "key": "food", "name": "Food",
      "priority": "high", "min_cents": 0, "base_share": 30, "updated_at": "2026-12-01T00:00:00Z" }
  ],
  "income_sources": [
    { "id": "aaaaaaaa-1111-0000-0000-000000000102", "user_id": "bbbbbbbb-0000-0000-0000-000000000000", "name": "Salary",
      "amount_cents": 200000, "frequency": "monthly", "kind": "regular" }
  ],
  "fixed_expenses": [
    { "id": "aaaaaaaa-1111-0000-0000-000000000103", "user_id": "bbbbbbbb-0000-0000-0000-000000000000", "name": "Rent",
      "amount_cents": 65000, "frequency": "monthly", "due_day": 5, "due_month": null }
  ],
  "goals": [
    { "id": "aaaaaaaa-1111-0000-0000-000000000104", "user_id": "bbbbbbbb-0000-0000-0000-000000000000", "kind": "reserve",
      "name": "Reserve", "target_cents": 300000, "saved_cents": 1000, "target_date": null, "reserve_months": 3 }
  ],
  "recurring_payments": [
    { "id": "aaaaaaaa-1111-0000-0000-000000000105", "user_id": "bbbbbbbb-0000-0000-0000-000000000000", "amount_cents": 1500,
      "description": "Gym", "category_id": "aaaaaaaa-1111-0000-0000-000000000101", "frequency": "weekly",
      "start_date": "2026-12-01", "end_date": null, "occurrences": 2, "active": false }
  ],
  "expenses": [
    { "id": "aaaaaaaa-1111-0000-0000-000000000106", "user_id": "bbbbbbbb-0000-0000-0000-000000000000", "amount_cents": 1500,
      "description": "Gym", "category_id": "aaaaaaaa-1111-0000-0000-000000000101", "spent_on": "2026-12-08", "source": "recurring",
      "recurring_id": "aaaaaaaa-1111-0000-0000-000000000105", "import_hash": null,
      "account_id": "aaaaaaaa-1111-0000-0000-000000000120", "balance_at": "2026-12-08T12:00:00Z",
      "created_at": "2026-12-08T12:00:00Z", "updated_at": "2026-12-10T12:00:00Z" },
    { "id": "aaaaaaaa-1111-0000-0000-000000000107", "amount_cents": 500, "category_id": "aaaaaaaa-1111-0000-0000-000000000101",
      "spent_on": "2026-12-11" }
  ],
  "fixed_payments": [
    { "id": "aaaaaaaa-1111-0000-0000-000000000103:2026-12-05", "user_id": "bbbbbbbb-0000-0000-0000-000000000000",
      "fixed_id": "aaaaaaaa-1111-0000-0000-000000000103", "due_date": "2026-12-05", "amount_cents": 65000, "paid_on": "2026-12-05",
      "account_id": "aaaaaaaa-1111-0000-0000-000000000120", "balance_at": "2026-12-05T10:00:00Z" }
  ],
  "income_receipts": [
    { "id": "aaaaaaaa-1111-0000-0000-000000000110", "user_id": "bbbbbbbb-0000-0000-0000-000000000000",
      "source_id": "aaaaaaaa-1111-0000-0000-000000000102", "amount_cents": 200000, "received_on": "2026-12-02",
      "account_id": "aaaaaaaa-1111-0000-0000-000000000120", "balance_at": "2026-12-02T09:00:00Z" }
  ],
  "classifier_corrections": [
    { "id": "aaaaaaaa-1111-0000-0000-000000000111", "user_id": "bbbbbbbb-0000-0000-0000-000000000000", "description": "lidl",
      "category_id": "aaaaaaaa-1111-0000-0000-000000000101" }
  ],
  "period_closures": [
    { "id": "2026-11-02", "user_id": "bbbbbbbb-0000-0000-0000-000000000000", "period_start": "2026-11-02",
      "period_end": "2026-12-01", "limit_cents": 100000, "spent_cents": 90000, "savings_cents": 20000, "carryover_cents": 10000 }
  ]
}
$json$, true);

select lives_ok($$select public.replace_my_data(current_setting('test.payload')::jsonb)$$, 'A can replace own data');

select is((select count(*) from public.profiles), 1::bigint, 'A has 1 profile');
select is((select count(*) from public.accounts), 1::bigint, 'A has 1 account');
select is((select count(*) from public.categories), 1::bigint, 'A has 1 category');
select is((select count(*) from public.income_sources), 1::bigint, 'A has 1 income_source');
select is((select count(*) from public.fixed_expenses), 1::bigint, 'A has 1 fixed_expense');
select is((select count(*) from public.goals), 1::bigint, 'A has 1 goal');
select is((select count(*) from public.recurring_payments), 1::bigint, 'A has 1 recurring_payment');
select is((select count(*) from public.expenses), 2::bigint, 'A has 2 expenses');
select is((select count(*) from public.fixed_payments), 1::bigint, 'A has 1 fixed_payment');
select is((select count(*) from public.income_receipts), 1::bigint, 'A has 1 income_receipt');
select is((select count(*) from public.classifier_corrections), 1::bigint, 'A has 1 classifier_correction');
select is((select count(*) from public.period_closures), 1::bigint, 'A has 1 period_closure');

select is(
  (select count(*) from public.expenses where id = 'aaaaaaaa-0000-0000-0000-000000000006')
  + (select count(*) from public.categories where id = 'aaaaaaaa-0000-0000-0000-000000000001')
  + (select count(*) from public.accounts where id = 'aaaaaaaa-0000-0000-0000-000000000020'),
  0::bigint,
  'previous rows of A are gone'
);
select is((select payday from public.profiles), 10::smallint, 'profile comes from the payload');
select is(
  (select updated_at from public.expenses where id = 'aaaaaaaa-1111-0000-0000-000000000106'),
  '2026-12-10T12:00:00Z'::timestamptz,
  'updated_at is taken from the payload'
);
select is(
  (select created_at from public.expenses where id = 'aaaaaaaa-1111-0000-0000-000000000106'),
  '2026-12-08T12:00:00Z'::timestamptz,
  'created_at is taken from the payload'
);
select results_eq(
  $$select description, source, updated_at = now() from public.expenses where id = 'aaaaaaaa-1111-0000-0000-000000000107'$$,
  $$values ('', 'manual', true)$$,
  'missing columns fall back to defaults'
);

reset role;

select is(
  (select count(*) from public.profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.accounts where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.categories where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.income_sources where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.fixed_expenses where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.goals where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.recurring_payments where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.expenses where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.fixed_payments where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.income_receipts where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.classifier_corrections where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.period_closures where user_id = 'aaaaaaaa-0000-0000-0000-000000000000'),
  13::bigint,
  'payload user_id is ignored: all rows belong to A'
);
select results_eq(
  $$select (select payday from public.profiles where user_id = 'bbbbbbbb-0000-0000-0000-000000000000'),
           (select count(*) from public.categories where user_id = 'bbbbbbbb-0000-0000-0000-000000000000'),
           (select count(*) from public.expenses where user_id = 'bbbbbbbb-0000-0000-0000-000000000000' and description = 'Coffee'),
           (select count(*) from public.accounts where user_id = 'bbbbbbbb-0000-0000-0000-000000000000')$$,
  $$values (20::smallint, 1::bigint, 1::bigint, 0::bigint)$$,
  'rows of B are untouched'
);

-- user A: an invalid row aborts the whole replacement
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-0000-0000-000000000000', 'role', 'authenticated')::text, true);

select set_config(
  'test.bad_payload',
  jsonb_build_object(
    'categories', jsonb_build_array(jsonb_build_object('id', 'aaaaaaaa-2222-0000-0000-000000000101', 'name', 'Other', 'priority', 'low')),
    'expenses', jsonb_build_array(jsonb_build_object(
      'id', 'aaaaaaaa-2222-0000-0000-000000000106', 'amount_cents', -5,
      'category_id', 'aaaaaaaa-2222-0000-0000-000000000101', 'spent_on', '2026-12-12'
    ))
  )::text,
  true
);

select throws_ok($$select public.replace_my_data(current_setting('test.bad_payload')::jsonb)$$, '23514', null, 'invalid row raises');
select results_eq(
  $$select (select count(*) from public.profiles), (select count(*) from public.categories),
           (select count(*) from public.expenses), (select count(*) from public.fixed_payments),
           (select count(*) from public.categories where id = 'aaaaaaaa-2222-0000-0000-000000000101')$$,
  $$values (1::bigint, 1::bigint, 2::bigint, 1::bigint, 0::bigint)$$,
  'failed replacement rolls back completely'
);
select throws_ok($$select public.replace_my_data('[]'::jsonb)$$, '22023', null, 'payload must be an object');

-- anon cannot call the RPCs
reset role;
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
select throws_ok($$select public.replace_my_data('{}'::jsonb)$$, '42501', null, 'anon cannot execute replace_my_data');
select throws_ok($$select public.materialize_my_recurring()$$, '42501', null, 'anon cannot execute materialize_my_recurring');
reset role;

-- materialize_my_recurring links the default account
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-0000-0000-000000000000', 'role', 'authenticated')::text, true);

select set_config(
  'test.recurring_payload',
  jsonb_build_object(
    'accounts', jsonb_build_array(
      jsonb_build_object('id', 'aaaaaaaa-3333-0000-0000-000000000121', 'name', 'Wallet', 'kind', 'cash', 'balance_cents', 1000,
        'as_of', '2026-01-01T00:00:00Z', 'created_at', '2026-01-01T00:00:00Z'),
      jsonb_build_object('id', 'aaaaaaaa-3333-0000-0000-000000000120', 'name', 'Bank', 'kind', 'bank', 'balance_cents', 50000,
        'as_of', ((current_date - 7)::timestamp + interval '12 hours') at time zone 'UTC', 'created_at', '2026-06-01T00:00:00Z')
    ),
    'categories', jsonb_build_array(jsonb_build_object('id', 'aaaaaaaa-3333-0000-0000-000000000101', 'key', 'food', 'name', 'Food', 'priority', 'high')),
    'recurring_payments', jsonb_build_array(jsonb_build_object(
      'id', 'aaaaaaaa-3333-0000-0000-000000000105', 'amount_cents', 1500, 'description', 'Gym',
      'category_id', 'aaaaaaaa-3333-0000-0000-000000000101', 'frequency', 'weekly', 'start_date', current_date - 14
    ))
  )::text,
  true
);
select public.replace_my_data(current_setting('test.recurring_payload')::jsonb);

select is(public.materialize_my_recurring(), 3, 'A materializes 3 weekly occurrences');
select is(
  (select count(*) from public.expenses where recurring_id = 'aaaaaaaa-3333-0000-0000-000000000105' and account_id = 'aaaaaaaa-3333-0000-0000-000000000120'),
  3::bigint,
  'occurrences are linked to the bank account (preferred over an older cash account)'
);
select results_eq(
  $$select spent_on, balance_at from public.expenses where recurring_id = 'aaaaaaaa-3333-0000-0000-000000000105' order by spent_on$$,
  $$values (current_date - 14, null::timestamptz), (current_date - 7, null::timestamptz), (current_date, now())$$,
  'balance_at is set only for occurrences after the as_of date'
);
select is(public.materialize_my_recurring(), 0, 'materialization is idempotent');

update public.recurring_payments set occurrences = 0, updated_at = now() where id = 'aaaaaaaa-3333-0000-0000-000000000105';
select is(public.materialize_my_recurring(), 0, 'already materialized dates are not duplicated');
select is((select count(*) from public.expenses where recurring_id = 'aaaaaaaa-3333-0000-0000-000000000105'), 3::bigint, 'still 3 occurrences');
select is((select occurrences from public.recurring_payments where id = 'aaaaaaaa-3333-0000-0000-000000000105'), 3, 'occurrences counter is restored');

-- without accounts, occurrences stay unlinked
select public.replace_my_data(
  (current_setting('test.recurring_payload')::jsonb - 'accounts')
);
select is(public.materialize_my_recurring(), 3, 'A materializes again after replacement');
select is(
  (select count(*) from public.expenses where account_id is null and balance_at is null),
  3::bigint,
  'occurrences without an account have no account_id nor balance_at'
);

reset role;

select * from finish();
rollback;
