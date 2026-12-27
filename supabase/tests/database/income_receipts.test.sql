begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@test.local', '', '{}', '{}', now(), now()),
  ('bbbbbbbb-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@test.local', '', '{}', '{}', now(), now());

-- user A
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-0000-0000-000000000000', 'role', 'authenticated')::text, true);

insert into public.income_sources (id, name, amount_cents, frequency, kind) values ('aaaaaaaa-0000-0000-0000-000000000002', 'Freelance', 0, 'monthly', 'irregular');
insert into public.income_receipts (id, source_id, amount_cents, received_on, note)
values ('aaaaaaaa-0000-0000-0000-000000000010', 'aaaaaaaa-0000-0000-0000-000000000002', 50000, current_date, 'Invoice 1');

-- user B
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000000', 'role', 'authenticated')::text, true);

select is((select count(*) from public.income_receipts), 0::bigint, 'B cannot see income_receipts of A');
select results_eq($$with u as (update public.income_receipts set note = 'x' returning 1) select count(*) from u$$, array[0::bigint], 'B cannot update income_receipts of A');
select results_eq($$with d as (delete from public.income_receipts returning 1) select count(*) from d$$, array[0::bigint], 'B cannot delete income_receipts of A');
select throws_ok(
  $$insert into public.income_receipts (user_id, source_id, amount_cents, received_on) values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000002', 1, current_date)$$,
  '42501', null, 'B cannot insert income_receipt for A'
);
select throws_ok(
  $$insert into public.income_receipts (source_id, amount_cents, received_on) values ('aaaaaaaa-0000-0000-0000-000000000002', 1, current_date)$$,
  '23503', null, 'B cannot reference income_source of A'
);
select throws_ok($$insert into public.profiles (windfall_savings_pct) values (101)$$, '23514', null, 'windfall_savings_pct above 100 is rejected');
select throws_ok($$insert into public.goals (kind, name, target_cents, reserve_months) values ('reserve', 'Reserve', 0, 2)$$, '23514', null, 'reserve_months outside 1/3/6 is rejected');
select throws_ok($$insert into public.goals (kind, name, target_cents, reserve_months) values ('goal', 'Car', 1000, 3)$$, '23514', null, 'reserve_months on a goal is rejected');
select lives_ok($$insert into public.goals (kind, name, target_cents, reserve_months) values ('reserve', 'Reserve', 0, 3)$$, 'reserve_months on a reserve is accepted');

-- user A again
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-0000-0000-000000000000', 'role', 'authenticated')::text, true);

select is((select note from public.income_receipts where id = 'aaaaaaaa-0000-0000-0000-000000000010'), 'Invoice 1', 'receipt of A is intact');
select throws_ok($$insert into public.income_receipts (source_id, amount_cents, received_on) values ('aaaaaaaa-0000-0000-0000-000000000002', 0, current_date)$$, '23514', null, 'zero amount is rejected');
select throws_ok($$insert into public.income_receipts (source_id, amount_cents, received_on, note) values ('aaaaaaaa-0000-0000-0000-000000000002', 1, current_date, repeat('x', 201))$$, '23514', null, 'note longer than 200 chars is rejected');

update public.income_receipts set note = 'Stale', updated_at = now() - interval '1 day' where id = 'aaaaaaaa-0000-0000-0000-000000000010';
select is((select note from public.income_receipts where id = 'aaaaaaaa-0000-0000-0000-000000000010'), 'Invoice 1', 'keep_newest ignores older updated_at');

delete from public.income_sources where id = 'aaaaaaaa-0000-0000-0000-000000000002';

reset role;

select is((select count(*) from public.income_receipts where source_id = 'aaaaaaaa-0000-0000-0000-000000000002'), 0::bigint, 'deleting an income_source cascades to its receipts');

set local role anon;
select throws_ok('select * from public.income_receipts', '42501', null, 'anon cannot read income_receipts');
reset role;

select * from finish();
rollback;
