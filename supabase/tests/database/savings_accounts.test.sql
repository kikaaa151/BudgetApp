begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('cccccccc-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'c@test.local', '', '{}', '{}', now(), now());

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-0000-0000-000000000000', 'role', 'authenticated')::text, true);

select lives_ok($$insert into public.accounts (name, kind, balance_cents) values ('Savings', 'savings', 250000)$$, 'savings kind is accepted');
select lives_ok($$insert into public.accounts (name, kind, balance_cents) values ('Wallet', 'cash', 1000)$$, 'cash kind is still accepted');
select throws_ok($$insert into public.accounts (name, kind, balance_cents) values ('Foo', 'foo', 1)$$, '23514', null, 'unknown kind is rejected');
select is((select count(*) from public.accounts where kind = 'savings'), 1::bigint, 'savings account is stored');

reset role;
select * from finish();
rollback;
