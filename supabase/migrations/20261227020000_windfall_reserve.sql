alter table public.profiles
  add column windfall_savings_pct smallint not null default 70
    constraint profiles_windfall_savings_pct_check check (windfall_savings_pct between 0 and 100);

alter table public.goals
  add column reserve_months smallint
    constraint goals_reserve_months_check check (reserve_months in (1, 3, 6)),
  add constraint goals_reserve_months_kind_check check (kind = 'reserve' or reserve_months is null);

do $$
begin
  if not exists (
    select 1
    from pg_constraint c
    where c.conrelid = 'public.income_sources'::regclass
      and c.contype in ('u', 'p')
      and (
        select array_agg(a.attname::text order by a.attname)
        from unnest(c.conkey) k
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k
      ) = array['id', 'user_id']
  ) then
    alter table public.income_sources add constraint income_sources_id_user_id_key unique (id, user_id);
  end if;
end;
$$;

create table public.income_receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_id uuid not null,
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 100000000000),
  received_on date not null,
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (source_id, user_id) references public.income_sources (id, user_id) on delete cascade
);

create index income_receipts_user_id_received_on_idx on public.income_receipts (user_id, received_on desc);
create index income_receipts_source_id_idx on public.income_receipts (source_id);

create trigger keep_newest before update on public.income_receipts
  for each row execute function public.keep_newest();

alter table public.income_receipts enable row level security;

revoke all on table public.income_receipts from anon, authenticated;
grant select, insert, update, delete on table public.income_receipts to authenticated;

create policy income_receipts_select_own on public.income_receipts
  for select to authenticated using (user_id = (select auth.uid()));
create policy income_receipts_insert_own on public.income_receipts
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy income_receipts_update_own on public.income_receipts
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy income_receipts_delete_own on public.income_receipts
  for delete to authenticated using (user_id = (select auth.uid()));
