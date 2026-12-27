-- Recurring occurrences are statement-like entries: they are linked to the user's default account
-- (bank first, then any; oldest first) and only affect its balance when dated after the account's as_of date.
-- as_of is compared as a UTC date, matching the client's `asOf.slice(0, 10)`.
create or replace function private.materialize_recurring(p_user uuid, p_today date)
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
  v_account_id uuid;
  v_as_of_date date;
begin
  for r in
    select rp.*
    from public.recurring_payments rp
    where rp.active and (p_user is null or rp.user_id = p_user)
    for update of rp
  loop
    v_account_id := null;
    v_as_of_date := null;
    select a.id, (a.as_of at time zone 'UTC')::date
    into v_account_id, v_as_of_date
    from public.accounts a
    where a.user_id = r.user_id
    order by (a.kind = 'bank') desc, a.created_at, a.id
    limit 1;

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

      insert into public.expenses (
        user_id, amount_cents, description, category_id, spent_on, source, recurring_id, account_id, balance_at
      )
      values (
        r.user_id, r.amount_cents, r.description, r.category_id, v_next, 'recurring', r.id, v_account_id,
        case when v_account_id is not null and v_next > v_as_of_date then now() end
      )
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

-- Atomically replaces all data of the calling user (e.g. restoring a backup or the first upload of local data).
-- SECURITY INVOKER: RLS applies, and user_id is always forced to auth.uid().
-- Payload: { "profile": {...} | null, "<table>": [ {...snake_case columns...} ] }; missing keys mean empty.
create function public.replace_my_data(payload jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception 'payload must be a JSON object' using errcode = '22023';
  end if;
  -- JSON nulls behave like missing keys/columns ("profile": null, "goals": null, "end_date": null, ...).
  payload := jsonb_strip_nulls(payload);

  delete from public.expenses where user_id = v_user;
  delete from public.fixed_payments where user_id = v_user;
  delete from public.income_receipts where user_id = v_user;
  delete from public.classifier_corrections where user_id = v_user;
  delete from public.recurring_payments where user_id = v_user;
  delete from public.period_closures where user_id = v_user;
  delete from public.goals where user_id = v_user;
  delete from public.fixed_expenses where user_id = v_user;
  delete from public.income_sources where user_id = v_user;
  delete from public.categories where user_id = v_user;
  delete from public.accounts where user_id = v_user;
  delete from public.profiles where user_id = v_user;

  if jsonb_typeof(payload -> 'profile') = 'object' then
    insert into public.profiles (
      user_id, payday, savings_pct, windfall_savings_pct, onboarding_done, language, created_at, updated_at
    )
    select v_user, coalesce(p.payday, 2), coalesce(p.savings_pct, 20), coalesce(p.windfall_savings_pct, 70),
      coalesce(p.onboarding_done, false), coalesce(p.language, 'sk'),
      coalesce(p.created_at, now()), coalesce(p.updated_at, now())
    from jsonb_populate_record(null::public.profiles, payload -> 'profile') p;
  end if;

  insert into public.accounts (id, user_id, name, kind, balance_cents, as_of, created_at, updated_at)
  select coalesce(t.id, gen_random_uuid()), v_user, t.name, t.kind, t.balance_cents, coalesce(t.as_of, now()),
    coalesce(t.created_at, now()), coalesce(t.updated_at, now())
  from jsonb_populate_recordset(null::public.accounts, coalesce(payload -> 'accounts', '[]')) t;

  insert into public.categories (id, user_id, key, name, priority, min_cents, base_share, created_at, updated_at)
  select coalesce(t.id, gen_random_uuid()), v_user, t.key, t.name, t.priority, coalesce(t.min_cents, 0),
    coalesce(t.base_share, 10), coalesce(t.created_at, now()), coalesce(t.updated_at, now())
  from jsonb_populate_recordset(null::public.categories, coalesce(payload -> 'categories', '[]')) t;

  insert into public.income_sources (id, user_id, name, amount_cents, frequency, kind, created_at, updated_at)
  select coalesce(t.id, gen_random_uuid()), v_user, t.name, t.amount_cents, t.frequency, t.kind,
    coalesce(t.created_at, now()), coalesce(t.updated_at, now())
  from jsonb_populate_recordset(null::public.income_sources, coalesce(payload -> 'income_sources', '[]')) t;

  insert into public.fixed_expenses (
    id, user_id, name, amount_cents, frequency, due_day, due_month, created_at, updated_at
  )
  select coalesce(t.id, gen_random_uuid()), v_user, t.name, t.amount_cents, t.frequency, coalesce(t.due_day, 1),
    t.due_month, coalesce(t.created_at, now()), coalesce(t.updated_at, now())
  from jsonb_populate_recordset(null::public.fixed_expenses, coalesce(payload -> 'fixed_expenses', '[]')) t;

  insert into public.goals (
    id, user_id, kind, name, target_cents, saved_cents, target_date, reserve_months, created_at, updated_at
  )
  select coalesce(t.id, gen_random_uuid()), v_user, t.kind, t.name, t.target_cents, coalesce(t.saved_cents, 0),
    t.target_date, t.reserve_months, coalesce(t.created_at, now()), coalesce(t.updated_at, now())
  from jsonb_populate_recordset(null::public.goals, coalesce(payload -> 'goals', '[]')) t;

  insert into public.recurring_payments (
    id, user_id, amount_cents, description, category_id, frequency, start_date, end_date, occurrences, active,
    created_at, updated_at
  )
  select coalesce(t.id, gen_random_uuid()), v_user, t.amount_cents, t.description, t.category_id, t.frequency,
    t.start_date, t.end_date, coalesce(t.occurrences, 0), coalesce(t.active, true),
    coalesce(t.created_at, now()), coalesce(t.updated_at, now())
  from jsonb_populate_recordset(null::public.recurring_payments, coalesce(payload -> 'recurring_payments', '[]')) t;

  insert into public.expenses (
    id, user_id, amount_cents, description, category_id, spent_on, source, recurring_id, import_hash,
    account_id, balance_at, created_at, updated_at
  )
  select coalesce(t.id, gen_random_uuid()), v_user, t.amount_cents, coalesce(t.description, ''), t.category_id,
    t.spent_on, coalesce(t.source, 'manual'), t.recurring_id, t.import_hash, t.account_id, t.balance_at,
    coalesce(t.created_at, now()), coalesce(t.updated_at, now())
  from jsonb_populate_recordset(null::public.expenses, coalesce(payload -> 'expenses', '[]')) t;

  insert into public.fixed_payments (
    id, user_id, fixed_id, due_date, amount_cents, paid_on, account_id, balance_at, created_at, updated_at
  )
  select t.id, v_user, t.fixed_id, t.due_date, t.amount_cents, t.paid_on, t.account_id, t.balance_at,
    coalesce(t.created_at, now()), coalesce(t.updated_at, now())
  from jsonb_populate_recordset(null::public.fixed_payments, coalesce(payload -> 'fixed_payments', '[]')) t;

  insert into public.income_receipts (
    id, user_id, source_id, amount_cents, received_on, note, account_id, balance_at, created_at, updated_at
  )
  select coalesce(t.id, gen_random_uuid()), v_user, t.source_id, t.amount_cents, t.received_on,
    coalesce(t.note, ''), t.account_id, t.balance_at, coalesce(t.created_at, now()), coalesce(t.updated_at, now())
  from jsonb_populate_recordset(null::public.income_receipts, coalesce(payload -> 'income_receipts', '[]')) t;

  insert into public.classifier_corrections (id, user_id, description, category_id, created_at, updated_at)
  select coalesce(t.id, gen_random_uuid()), v_user, t.description, t.category_id,
    coalesce(t.created_at, now()), coalesce(t.updated_at, now())
  from jsonb_populate_recordset(
    null::public.classifier_corrections, coalesce(payload -> 'classifier_corrections', '[]')
  ) t;

  insert into public.period_closures (
    id, user_id, period_start, period_end, limit_cents, spent_cents, savings_cents, carryover_cents,
    created_at, updated_at
  )
  select t.id, v_user, t.period_start, t.period_end, coalesce(t.limit_cents, 0), coalesce(t.spent_cents, 0),
    coalesce(t.savings_cents, 0), coalesce(t.carryover_cents, 0),
    coalesce(t.created_at, now()), coalesce(t.updated_at, now())
  from jsonb_populate_recordset(null::public.period_closures, coalesce(payload -> 'period_closures', '[]')) t;
end;
$$;

revoke execute on function public.replace_my_data(jsonb) from public, anon;
grant execute on function public.replace_my_data(jsonb) to authenticated;
