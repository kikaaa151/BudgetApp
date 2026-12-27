create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  payday smallint not null default 2 check (payday between 1 and 31),
  savings_pct smallint not null default 20 check (savings_pct between 0 and 80),
  onboarding_done boolean not null default false,
  language text not null default 'sk' check (language in ('sk', 'en', 'de')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.income_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  amount_cents bigint not null check (amount_cents between 0 and 100000000000),
  frequency text not null check (frequency in ('monthly', 'yearly')),
  kind text not null check (kind in ('regular', 'irregular')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.fixed_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  amount_cents bigint not null check (amount_cents between 0 and 100000000000),
  frequency text not null check (frequency in ('monthly', 'yearly')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text check (key in ('food', 'transport', 'housing_other', 'health', 'entertainment', 'clothing', 'other')),
  name text not null check (char_length(name) between 1 and 50),
  priority text not null check (priority in ('low', 'medium', 'high')),
  min_cents bigint not null default 0 check (min_cents >= 0),
  base_share integer not null default 10 check (base_share between 0 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, key),
  unique (id, user_id)
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('goal', 'reserve')),
  name text not null check (char_length(name) between 1 and 100),
  target_cents bigint not null check (target_cents >= 0),
  saved_cents bigint not null default 0 check (saved_cents >= 0),
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.recurring_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  amount_cents bigint not null check (amount_cents > 0),
  description text not null check (char_length(description) <= 200),
  category_id uuid not null,
  frequency text not null check (frequency in ('weekly', 'monthly', 'yearly')),
  start_date date not null,
  end_date date check (end_date is null or end_date >= start_date),
  occurrences integer not null default 0 check (occurrences >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete no action
);

create index recurring_payments_category_id_idx on public.recurring_payments (category_id);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 100000000000),
  description text not null default '' check (char_length(description) <= 200),
  category_id uuid not null,
  spent_on date not null,
  source text not null default 'manual' check (source in ('manual', 'import', 'recurring')),
  recurring_id uuid,
  import_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete no action,
  foreign key (recurring_id, user_id) references public.recurring_payments (id, user_id) on delete set null (recurring_id),
  unique (user_id, import_hash),
  unique (recurring_id, spent_on)
);

create index expenses_user_id_spent_on_idx on public.expenses (user_id, spent_on desc);
create index expenses_category_id_idx on public.expenses (category_id);

create table public.classifier_corrections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 200),
  category_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade
);

create index classifier_corrections_category_id_idx on public.classifier_corrections (category_id);

create table public.period_closures (
  id text not null check (id ~ '^\d{4}-\d{2}-\d{2}$'),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  period_start date not null,
  period_end date not null,
  limit_cents bigint not null default 0 check (limit_cents >= 0),
  spent_cents bigint not null default 0 check (spent_cents >= 0),
  savings_cents bigint not null default 0 check (savings_cents >= 0),
  carryover_cents bigint not null default 0 check (carryover_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create function public.keep_newest()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'user_id cannot be changed' using errcode = '42501';
  end if;
  if new.updated_at < old.updated_at then
    return old;
  end if;
  return new;
end;
$$;

revoke execute on function public.keep_newest() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'income_sources', 'fixed_expenses', 'categories', 'goals',
    'recurring_payments', 'expenses', 'classifier_corrections', 'period_closures'
  ]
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

create schema private;
revoke all on schema private from public, anon, authenticated;

create function private.materialize_recurring(p_user uuid, p_today date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_next date;
  v_occurrences integer;
  v_iterations integer;
  v_rows integer;
  v_inserted integer := 0;
begin
  for r in
    select rp.*
    from public.recurring_payments rp
    where rp.active and (p_user is null or rp.user_id = p_user)
    for update of rp
  loop
    v_occurrences := r.occurrences;
    v_iterations := 0;
    loop
      v_next := case r.frequency
        when 'weekly' then (r.start_date + v_occurrences * interval '7 days')::date
        when 'monthly' then (r.start_date + make_interval(months => v_occurrences))::date
        else (r.start_date + make_interval(years => v_occurrences))::date
      end;
      exit when v_next > p_today
        or (r.end_date is not null and v_next > r.end_date)
        or v_iterations >= 500;

      insert into public.expenses (user_id, amount_cents, description, category_id, spent_on, source, recurring_id)
      values (r.user_id, r.amount_cents, r.description, r.category_id, v_next, 'recurring', r.id)
      on conflict (recurring_id, spent_on) do nothing;
      get diagnostics v_rows = row_count;

      v_inserted := v_inserted + v_rows;
      v_occurrences := v_occurrences + 1;
      v_iterations := v_iterations + 1;
    end loop;

    if v_occurrences <> r.occurrences then
      update public.recurring_payments
      set occurrences = v_occurrences, updated_at = now()
      where id = r.id;
    end if;
  end loop;

  return v_inserted;
end;
$$;

revoke execute on function private.materialize_recurring(uuid, date) from public, anon, authenticated;

create function public.materialize_my_recurring()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  return private.materialize_recurring(v_user, current_date);
end;
$$;

revoke execute on function public.materialize_my_recurring() from public, anon;
grant execute on function public.materialize_my_recurring() to authenticated;

create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'materialize-recurring',
  '15 3 * * *',
  $$select private.materialize_recurring(null, current_date)$$
);
