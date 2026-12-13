-- Archiving finished batches. Safe to run again.
alter table public.batches add column if not exists archived boolean not null default false;

-- security definer: reads batches without running its access rules, which themselves look at pages
create or replace function public.rs_batch_archived(p_batch uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select archived from public.batches where id = p_batch), false)
$$;
revoke all on function public.rs_batch_archived(uuid) from public, anon;
grant execute on function public.rs_batch_archived(uuid) to authenticated;

drop policy if exists rs_archived on public.pages;
create policy rs_archived on public.pages as restrictive for select to authenticated
  using (public.rs_is_admin() or not public.rs_batch_archived(batch_id));
