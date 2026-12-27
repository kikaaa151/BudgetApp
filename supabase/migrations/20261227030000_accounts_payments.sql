alter table public.fixed_expenses
  add column due_day smallint not null default 1
    constraint fixed_expenses_due_day_check check (due_day between 1 and 31),
  add column due_month smallint
    constraint fixed_expenses_due_month_check check (due_month between 1 and 12);

-- Backfill existing rows the same way the client upgrades old backups: due on payday, yearly in January.
update public.fixed_expenses f
set due_day = p.payday
from public.profiles p
where p.user_id = f.user_id;

update public.fixed_expenses
set due_month = 1
where frequency = 'yearly' and due_month is null;

alter table public.fixed_expenses
  add constraint fixed_expenses_due_month_frequency_check check ((frequency = 'yearly') = (due_month is not null));

do $$
begin
  if not exists (
    select 1
    from pg_constraint c
    where c.conrelid = 'public.fixed_expenses'::regclass
      and c.contype in ('u', 'p')
      and (
        select array_agg(a.attname::text order by a.attname)
        from unnest(c.conkey) k
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k
      ) = array['id', 'user_id']
  ) then
    alter table public.fixed_expenses add constraint fixed_expenses_id_user_id_key unique (id, user_id);
  end if;
end;
$$;

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  kind text not null check (kind in ('bank', 'cash')),
  balance_cents bigint not null check (balance_cents between -100000000000 and 100000000000),
  as_of timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index accounts_user_id_idx on public.accounts (user_id);

-- id mirrors the client key `${fixedId}:${dueDate}`.
create table public.fixed_payments (
  id text not null check (id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:\d{4}-\d{2}-\d{2}$'),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  fixed_id uuid not null,
  due_date date not null,
  amount_cents bigint not null check (amount_cents between 0 and 100000000000),
  paid_on date not null,
  account_id uuid,
  balance_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  constraint fixed_payments_id_matches_check check (left(id, 36)::uuid = fixed_id and right(id, 10)::date = due_date),
  unique (user_id, fixed_id, due_date),
  foreign key (fixed_id, user_id) references public.fixed_expenses (id, user_id) on delete cascade,
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id)
);

create index fixed_payments_account_id_idx on public.fixed_payments (account_id);

alter table public.expenses
  add column account_id uuid,
  add column balance_at timestamptz,
  add constraint expenses_account_id_user_id_fkey foreign key (account_id, user_id)
    references public.accounts (id, user_id) on delete set null (account_id);

create index expenses_account_id_idx on public.expenses (account_id);

alter table public.income_receipts
  add column account_id uuid,
  add column balance_at timestamptz,
  add constraint income_receipts_account_id_user_id_fkey foreign key (account_id, user_id)
    references public.accounts (id, user_id) on delete set null (account_id);

create index income_receipts_account_id_idx on public.income_receipts (account_id);

do $$
declare
  t text;
begin
  foreach t in array array['accounts', 'fixed_payments']
  loop
    execute format('create trigger keep_newest before update on public.%I for each row execute function public.keep_newest()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select_own', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_insert_own', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || '_update_own', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t || '_delete_own', t);
  end loop;
end;
$$;
