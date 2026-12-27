begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@test.local', '', '{}', '{}', now(), now()),
  ('bbbbbbbb-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@test.local', '', '{}', '{}', now(), now());

-- user A
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-0000-0000-000000000000', 'role', 'authenticated')::text, true);

insert into public.categories (id, key, name, priority) values ('aaaaaaaa-0000-0000-0000-000000000001', 'food', 'Food', 'high');
insert into public.income_sources (id, name, amount_cents, frequency, kind) values ('aaaaaaaa-0000-0000-0000-000000000002', 'Salary', 200000, 'monthly', 'regular');
insert into public.accounts (id, name, kind, balance_cents, as_of) values ('aaaaaaaa-0000-0000-0000-000000000020', 'Bank', 'bank', 100000, '2026-12-01T08:00:00Z');
insert into public.fixed_expenses (id, name, amount_cents, frequency, due_day) values ('aaaaaaaa-0000-0000-0000-000000000003', 'Rent', 65000, 'monthly', 5);
insert into public.fixed_payments (id, fixed_id, due_date, amount_cents, paid_on, account_id, balance_at)
values ('aaaaaaaa-0000-0000-0000-000000000003:2026-12-05', 'aaaaaaaa-0000-0000-0000-000000000003', '2026-12-05', 65000, '2026-12-05', 'aaaaaaaa-0000-0000-0000-000000000020', '2026-12-05T10:00:00Z');
insert into public.expenses (id, amount_cents, description, category_id, spent_on, account_id, balance_at)
values ('aaaaaaaa-0000-0000-0000-000000000006', 1200, 'Lunch', 'aaaaaaaa-0000-0000-0000-000000000001', '2026-12-10', 'aaaaaaaa-0000-0000-0000-000000000020', '2026-12-10T12:00:00Z');
insert into public.income_receipts (id, source_id, amount_cents, received_on, account_id)
values ('aaaaaaaa-0000-0000-0000-000000000010', 'aaaaaaaa-0000-0000-0000-000000000002', 200000, '2026-12-02', 'aaaaaaaa-0000-0000-0000-000000000020');

-- user B
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000000', 'role', 'authenticated')::text, true);

insert into public.categories (id, key, name, priority) values ('bbbbbbbb-0000-0000-0000-000000000001', 'food', 'Food', 'high');
insert into public.fixed_expenses (id, name, amount_cents, frequency, due_day) values ('bbbbbbbb-0000-0000-0000-000000000003', 'Phone', 1299, 'monthly', 10);

select is((select count(*) from public.accounts), 0::bigint, 'B cannot see accounts of A');
select is((select count(*) from public.fixed_payments), 0::bigint, 'B cannot see fixed_payments of A');
select results_eq($$with u as (update public.accounts set name = 'x' returning 1) select count(*) from u$$, array[0::bigint], 'B cannot update accounts of A');
select results_eq($$with u as (update public.fixed_payments set amount_cents = 0 returning 1) select count(*) from u$$, array[0::bigint], 'B cannot update fixed_payments of A');
select results_eq($$with d as (delete from public.fixed_payments returning 1) select count(*) from d$$, array[0::bigint], 'B cannot delete fixed_payments of A');
select results_eq($$with d as (delete from public.accounts returning 1) select count(*) from d$$, array[0::bigint], 'B cannot delete accounts of A');

select throws_ok(
  $$insert into public.accounts (user_id, name, kind, balance_cents) values ('aaaaaaaa-0000-0000-0000-000000000000', 'Evil', 'cash', 1)$$,
  '42501', null, 'B cannot insert account for A'
);
select throws_ok(
  $$insert into public.fixed_payments (user_id, id, fixed_id, due_date, amount_cents, paid_on) values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000003:2027-01-05', 'aaaaaaaa-0000-0000-0000-000000000003', '2027-01-05', 1, '2027-01-05')$$,
  '42501', null, 'B cannot insert fixed_payment for A'
);
select throws_ok(
  $$insert into public.fixed_payments (id, fixed_id, due_date, amount_cents, paid_on) values ('aaaaaaaa-0000-0000-0000-000000000003:2027-01-05', 'aaaaaaaa-0000-0000-0000-000000000003', '2027-01-05', 1, '2027-01-05')$$,
  '23503', null, 'B cannot reference fixed_expense of A'
);
select throws_ok(
  $$insert into public.fixed_payments (id, fixed_id, due_date, amount_cents, paid_on, account_id) values ('bbbbbbbb-0000-0000-0000-000000000003:2026-12-10', 'bbbbbbbb-0000-0000-0000-000000000003', '2026-12-10', 1299, '2026-12-10', 'aaaaaaaa-0000-0000-0000-000000000020')$$,
  '23503', null, 'B cannot reference account of A from a payment'
);
select throws_ok(
  $$insert into public.expenses (amount_cents, category_id, spent_on, account_id) values (1, 'bbbbbbbb-0000-0000-0000-000000000001', current_date, 'aaaaaaaa-0000-0000-0000-000000000020')$$,
  '23503', null, 'B cannot reference account of A from an expense'
);
select throws_ok(
  $$insert into public.fixed_payments (id, fixed_id, due_date, amount_cents, paid_on) values ('bbbbbbbb-0000-0000-0000-000000000003:2026-12-11', 'bbbbbbbb-0000-0000-0000-000000000003', '2026-12-10', 1299, '2026-12-10')$$,
  '23514', null, 'payment id must match fixed_id and due_date'
);

select throws_ok($$insert into public.fixed_expenses (name, amount_cents, frequency, due_day) values ('Insurance', 1, 'yearly', 10)$$, '23514', null, 'due_month is required for yearly');
select throws_ok($$insert into public.fixed_expenses (name, amount_cents, frequency, due_day, due_month) values ('Gym', 1, 'monthly', 10, 3)$$, '23514', null, 'due_month is forbidden for monthly');
select throws_ok($$insert into public.fixed_expenses (name, amount_cents, frequency, due_day) values ('Gym', 1, 'monthly', 32)$$, '23514', null, 'due_day 32 is rejected');
select lives_ok($$insert into public.fixed_expenses (name, amount_cents, frequency, due_day, due_month) values ('Insurance', 1, 'yearly', 31, 3)$$, 'yearly with due_month is accepted');

-- user A again
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-0000-0000-000000000000', 'role', 'authenticated')::text, true);

select is(
  (select count(*) from public.accounts where name = 'Bank')
  + (select count(*) from public.fixed_payments where amount_cents = 65000),
  2::bigint,
  'rows of A are intact'
);
select throws_ok(
  $$insert into public.fixed_payments (id, fixed_id, due_date, amount_cents, paid_on) values ('aaaaaaaa-0000-0000-0000-000000000003:2026-12-05', 'aaaaaaaa-0000-0000-0000-000000000003', '2026-12-05', 65000, '2026-12-06')$$,
  '23505', null, 'fixed expense can be paid only once per due date'
);

update public.accounts set name = 'Stale', updated_at = now() - interval '1 day' where id = 'aaaaaaaa-0000-0000-0000-000000000020';
select is((select name from public.accounts where id = 'aaaaaaaa-0000-0000-0000-000000000020'), 'Bank', 'keep_newest ignores older updated_at on accounts');

delete from public.accounts where id = 'aaaaaaaa-0000-0000-0000-000000000020';

select is((select account_id from public.fixed_payments where fixed_id = 'aaaaaaaa-0000-0000-0000-000000000003'), null::uuid, 'deleting an account unlinks its payments');
select is((select count(*) from public.fixed_payments where fixed_id = 'aaaaaaaa-0000-0000-0000-000000000003'), 1::bigint, 'deleting an account keeps its payments');
select is((select account_id from public.expenses where id = 'aaaaaaaa-0000-0000-0000-000000000006'), null::uuid, 'deleting an account unlinks its expenses');
select is((select account_id from public.income_receipts where id = 'aaaaaaaa-0000-0000-0000-000000000010'), null::uuid, 'deleting an account unlinks its income_receipts');
select is((select user_id from public.expenses where id = 'aaaaaaaa-0000-0000-0000-000000000006'), 'aaaaaaaa-0000-0000-0000-000000000000'::uuid, 'unlinking keeps user_id');

delete from public.fixed_expenses where id = 'aaaaaaaa-0000-0000-0000-000000000003';

reset role;

select is((select count(*) from public.fixed_payments where fixed_id = 'aaaaaaaa-0000-0000-0000-000000000003'), 0::bigint, 'deleting a fixed_expense cascades to its payments');

set local role anon;
select throws_ok('select * from public.accounts', '42501', null, 'anon cannot read accounts');
select throws_ok('select * from public.fixed_payments', '42501', null, 'anon cannot read fixed_payments');
reset role;

select * from finish();
rollback;
