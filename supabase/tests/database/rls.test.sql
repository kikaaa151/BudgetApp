begin;
create extension if not exists pgtap with schema extensions;
select plan(48);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@test.local', '', '{}', '{}', now(), now()),
  ('bbbbbbbb-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@test.local', '', '{}', '{}', now(), now());

-- user A
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-0000-0000-000000000000', 'role', 'authenticated')::text, true);

insert into public.profiles (payday) values (15);
insert into public.categories (id, key, name, priority) values ('aaaaaaaa-0000-0000-0000-000000000001', 'food', 'Food', 'high');
insert into public.income_sources (id, name, amount_cents, frequency, kind) values ('aaaaaaaa-0000-0000-0000-000000000002', 'Salary', 200000, 'monthly', 'regular');
insert into public.fixed_expenses (id, name, amount_cents, frequency) values ('aaaaaaaa-0000-0000-0000-000000000003', 'Rent', 80000, 'monthly');
insert into public.goals (id, kind, name, target_cents) values ('aaaaaaaa-0000-0000-0000-000000000004', 'goal', 'Car', 1000000);
insert into public.recurring_payments (id, amount_cents, description, category_id, frequency, start_date)
values ('aaaaaaaa-0000-0000-0000-000000000005', 1500, 'Gym', 'aaaaaaaa-0000-0000-0000-000000000001', 'weekly', current_date - 14);
insert into public.expenses (id, amount_cents, description, category_id, spent_on)
values ('aaaaaaaa-0000-0000-0000-000000000006', 1200, 'Lunch', 'aaaaaaaa-0000-0000-0000-000000000001', current_date);
insert into public.classifier_corrections (id, description, category_id) values ('aaaaaaaa-0000-0000-0000-000000000007', 'lidl', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.period_closures (id, period_start, period_end, limit_cents, spent_cents) values ('2026-11-15', '2026-11-15', '2026-12-14', 100000, 90000);

-- user B
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000000', 'role', 'authenticated')::text, true);

select is((select count(*) from public.profiles), 0::bigint, 'B cannot see profiles of A');
select is((select count(*) from public.categories), 0::bigint, 'B cannot see categories of A');
select is((select count(*) from public.income_sources), 0::bigint, 'B cannot see income_sources of A');
select is((select count(*) from public.fixed_expenses), 0::bigint, 'B cannot see fixed_expenses of A');
select is((select count(*) from public.goals), 0::bigint, 'B cannot see goals of A');
select is((select count(*) from public.recurring_payments), 0::bigint, 'B cannot see recurring_payments of A');
select is((select count(*) from public.expenses), 0::bigint, 'B cannot see expenses of A');
select is((select count(*) from public.classifier_corrections), 0::bigint, 'B cannot see classifier_corrections of A');
select is((select count(*) from public.period_closures), 0::bigint, 'B cannot see period_closures of A');

select results_eq($$with u as (update public.profiles set payday = 1 returning 1) select count(*) from u$$, array[0::bigint], 'B cannot update profiles of A');
select results_eq($$with u as (update public.categories set name = 'x' returning 1) select count(*) from u$$, array[0::bigint], 'B cannot update categories of A');
select results_eq($$with u as (update public.income_sources set name = 'x' returning 1) select count(*) from u$$, array[0::bigint], 'B cannot update income_sources of A');
select results_eq($$with u as (update public.fixed_expenses set name = 'x' returning 1) select count(*) from u$$, array[0::bigint], 'B cannot update fixed_expenses of A');
select results_eq($$with u as (update public.goals set name = 'x' returning 1) select count(*) from u$$, array[0::bigint], 'B cannot update goals of A');
select results_eq($$with u as (update public.recurring_payments set description = 'x' returning 1) select count(*) from u$$, array[0::bigint], 'B cannot update recurring_payments of A');
select results_eq($$with u as (update public.expenses set description = 'x' returning 1) select count(*) from u$$, array[0::bigint], 'B cannot update expenses of A');
select results_eq($$with u as (update public.classifier_corrections set description = 'x' returning 1) select count(*) from u$$, array[0::bigint], 'B cannot update classifier_corrections of A');
select results_eq($$with u as (update public.period_closures set spent_cents = 0 returning 1) select count(*) from u$$, array[0::bigint], 'B cannot update period_closures of A');

select results_eq($$with d as (delete from public.classifier_corrections returning 1) select count(*) from d$$, array[0::bigint], 'B cannot delete classifier_corrections of A');
select results_eq($$with d as (delete from public.expenses returning 1) select count(*) from d$$, array[0::bigint], 'B cannot delete expenses of A');
select results_eq($$with d as (delete from public.recurring_payments returning 1) select count(*) from d$$, array[0::bigint], 'B cannot delete recurring_payments of A');
select results_eq($$with d as (delete from public.categories returning 1) select count(*) from d$$, array[0::bigint], 'B cannot delete categories of A');
select results_eq($$with d as (delete from public.profiles returning 1) select count(*) from d$$, array[0::bigint], 'B cannot delete profiles of A');
select results_eq($$with d as (delete from public.income_sources returning 1) select count(*) from d$$, array[0::bigint], 'B cannot delete income_sources of A');
select results_eq($$with d as (delete from public.fixed_expenses returning 1) select count(*) from d$$, array[0::bigint], 'B cannot delete fixed_expenses of A');
select results_eq($$with d as (delete from public.goals returning 1) select count(*) from d$$, array[0::bigint], 'B cannot delete goals of A');
select results_eq($$with d as (delete from public.period_closures returning 1) select count(*) from d$$, array[0::bigint], 'B cannot delete period_closures of A');

select throws_ok($$insert into public.profiles (user_id) values ('aaaaaaaa-0000-0000-0000-000000000000')$$, '42501', null, 'B cannot insert profile for A');
select throws_ok($$insert into public.categories (user_id, name, priority) values ('aaaaaaaa-0000-0000-0000-000000000000', 'Evil', 'low')$$, '42501', null, 'B cannot insert category for A');
select throws_ok($$insert into public.income_sources (user_id, name, amount_cents, frequency, kind) values ('aaaaaaaa-0000-0000-0000-000000000000', 'Evil', 1, 'monthly', 'regular')$$, '42501', null, 'B cannot insert income_source for A');
select throws_ok($$insert into public.fixed_expenses (user_id, name, amount_cents, frequency) values ('aaaaaaaa-0000-0000-0000-000000000000', 'Evil', 1, 'monthly')$$, '42501', null, 'B cannot insert fixed_expense for A');
select throws_ok($$insert into public.goals (user_id, kind, name, target_cents) values ('aaaaaaaa-0000-0000-0000-000000000000', 'goal', 'Evil', 1)$$, '42501', null, 'B cannot insert goal for A');
select throws_ok($$insert into public.recurring_payments (user_id, amount_cents, description, category_id, frequency, start_date) values ('aaaaaaaa-0000-0000-0000-000000000000', 1, 'Evil', 'aaaaaaaa-0000-0000-0000-000000000001', 'monthly', current_date)$$, '42501', null, 'B cannot insert recurring_payment for A');
select throws_ok($$insert into public.expenses (user_id, amount_cents, category_id, spent_on) values ('aaaaaaaa-0000-0000-0000-000000000000', 1, 'aaaaaaaa-0000-0000-0000-000000000001', current_date)$$, '42501', null, 'B cannot insert expense for A');
select throws_ok($$insert into public.classifier_corrections (user_id, description, category_id) values ('aaaaaaaa-0000-0000-0000-000000000000', 'evil', 'aaaaaaaa-0000-0000-0000-000000000001')$$, '42501', null, 'B cannot insert classifier_correction for A');
select throws_ok($$insert into public.period_closures (user_id, id, period_start, period_end) values ('aaaaaaaa-0000-0000-0000-000000000000', '2026-10-15', '2026-10-15', '2026-11-14')$$, '42501', null, 'B cannot insert period_closure for A');

select throws_ok($$insert into public.expenses (amount_cents, category_id, spent_on) values (1, 'aaaaaaaa-0000-0000-0000-000000000001', current_date)$$, '23503', null, 'B cannot reference category of A');

select is(public.materialize_my_recurring(), 0, 'B materializes nothing');

reset role;

select is((select count(*) from public.expenses where user_id = 'aaaaaaaa-0000-0000-0000-000000000000'), 1::bigint, 'materialize as B did not touch recurring of A');
select is(
  (select count(*) from public.profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.categories where user_id = 'aaaaaaaa-0000-0000-0000-000000000000' and name = 'Food')
  + (select count(*) from public.income_sources where user_id = 'aaaaaaaa-0000-0000-0000-000000000000' and name = 'Salary')
  + (select count(*) from public.fixed_expenses where user_id = 'aaaaaaaa-0000-0000-0000-000000000000' and name = 'Rent')
  + (select count(*) from public.goals where user_id = 'aaaaaaaa-0000-0000-0000-000000000000' and name = 'Car')
  + (select count(*) from public.recurring_payments where user_id = 'aaaaaaaa-0000-0000-0000-000000000000' and description = 'Gym')
  + (select count(*) from public.expenses where user_id = 'aaaaaaaa-0000-0000-0000-000000000000' and description = 'Lunch')
  + (select count(*) from public.classifier_corrections where user_id = 'aaaaaaaa-0000-0000-0000-000000000000' and description = 'lidl')
  + (select count(*) from public.period_closures where user_id = 'aaaaaaaa-0000-0000-0000-000000000000' and spent_cents = 90000),
  9::bigint,
  'rows of A are intact'
);

-- user A again
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-0000-0000-000000000000', 'role', 'authenticated')::text, true);

select is(public.materialize_my_recurring(), 3, 'A materializes 3 weekly occurrences');
select is(public.materialize_my_recurring(), 0, 'materialization is idempotent');
select is((select occurrences from public.recurring_payments where id = 'aaaaaaaa-0000-0000-0000-000000000005'), 3, 'occurrences advanced');

update public.categories set name = 'Stale', updated_at = now() - interval '1 day' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select is((select name from public.categories where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'Food', 'keep_newest ignores older updated_at');

reset role;

select throws_ok($$update public.categories set user_id = 'bbbbbbbb-0000-0000-0000-000000000000' where id = 'aaaaaaaa-0000-0000-0000-000000000001'$$, '42501', 'user_id cannot be changed', 'user_id is immutable');

set local role anon;
select throws_ok('select * from public.expenses', '42501', null, 'anon cannot read expenses');
reset role;

select lives_ok($$delete from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000000'$$, 'deleting a user succeeds');
select is(
  (select count(*) from public.expenses where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.categories where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.recurring_payments where user_id = 'aaaaaaaa-0000-0000-0000-000000000000')
  + (select count(*) from public.profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000000'),
  0::bigint,
  'user data is removed by cascade'
);

select * from finish();
rollback;
