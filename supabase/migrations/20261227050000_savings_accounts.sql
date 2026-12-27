-- Allow savings accounts. The original check was declared inline (auto-named accounts_kind_check),
-- so drop every check constraint on accounts that references the kind column before adding the named one.
do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any (con.conkey)
    where con.conrelid = 'public.accounts'::regclass
      and con.contype = 'c'
      and a.attname = 'kind'
  loop
    execute format('alter table public.accounts drop constraint %I', c.conname);
  end loop;
end;
$$;

alter table public.accounts
  add constraint accounts_kind_check check (kind in ('bank', 'cash', 'savings'));
