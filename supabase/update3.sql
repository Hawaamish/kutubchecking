-- Usage tracking. Run after update2.sql. Safe to run again.
create table if not exists public.usage_daily(day date primary key, db_bytes bigint, storage_bytes bigint, egress_bytes bigint not null default 0);
alter table public.usage_daily enable row level security;

create or replace function public.usage_snapshot() returns void language sql security definer set search_path='' as $$
  insert into public.usage_daily(day,db_bytes,storage_bytes)
  select current_date, pg_database_size(current_database()), coalesce(sum((metadata->>'size')::bigint),0) from storage.objects
  on conflict(day) do update set db_bytes=excluded.db_bytes, storage_bytes=excluded.storage_bytes;
$$;
create or replace function public.log_egress(p_bytes bigint) returns void language sql security definer set search_path='' as $$
  insert into public.usage_daily(day,egress_bytes) select current_date, p_bytes where auth.uid() is not null and p_bytes between 1 and 20000000
  on conflict(day) do update set egress_bytes=public.usage_daily.egress_bytes+excluded.egress_bytes;
$$;
create or replace function public.usage_report() returns setof public.usage_daily language plpgsql security definer set search_path='' as $$
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  perform public.usage_snapshot();
  return query select * from public.usage_daily where day > current_date-30 order by day;
end $$;
revoke execute on function public.usage_snapshot(), public.log_egress(bigint), public.usage_report() from public, anon;
grant execute on function public.log_egress(bigint), public.usage_report() to authenticated;

-- daily record even when nobody opens the page (needs the pg_cron extension)
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('usage-daily','55 23 * * *','select public.usage_snapshot()');
exception when others then raise notice 'pg_cron not available: days are recorded when the admin opens Tools';
end $$;
