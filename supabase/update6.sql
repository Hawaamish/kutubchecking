-- =====================================================================================
-- Database update 6: hide taken-back pages from the researcher.
-- Run ONCE in Supabase > SQL Editor, AFTER update2.sql. Safe to run again.
-- If you ever run update2.sql again, run this file again afterwards: update2.sql
-- recreates the old access rules, which would make hidden pages visible.
-- =====================================================================================
begin;

alter table public.researcher_assignment_history add column if not exists hidden boolean not null default false;

-- a researcher reads only the history rows that are not hidden
drop policy if exists rah_own on public.researcher_assignment_history;
create policy rah_own on public.researcher_assignment_history for select to authenticated
  using (researcher_id = auth.uid() and not hidden);

-- ...and the old page, notes and image only while the row is not hidden
drop policy if exists rah_pages on public.pages;
create policy rah_pages on public.pages for select to authenticated
  using (exists (select 1 from public.researcher_assignment_history h where h.page_id = pages.id and h.researcher_id = auth.uid() and not h.hidden));
do $$
declare t text;
begin
  foreach t in array array['marks', 'callouts', 'ink_layers'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists rah_own_%s on public.%I', t, t);
      execute format('create policy rah_own_%s on public.%I for select to authenticated using (author_id = auth.uid() and exists (select 1 from public.researcher_assignment_history h where h.page_id = %I.page_id and h.researcher_id = auth.uid() and not h.hidden))', t, t, t);
    end if;
  end loop;
end $$;
do $$
begin
  execute 'drop policy if exists rah_page_images on storage.objects';
  execute $p$create policy rah_page_images on storage.objects for select to authenticated
    using (bucket_id = 'pages' and exists (select 1 from public.researcher_assignment_history h
           where h.researcher_id = auth.uid() and not h.hidden and h.page_id::text = (storage.foldername(name))[1]))$p$;
exception when others then
  raise notice 'Could not update the storage policy for old pages (%).', sqlerrm;
end $$;

-- the normal take back: always leaves the pages visible (same as before, plus hidden = false)
create or replace function public.take_back_pages(p_researcher uuid, p_pages uuid[], p_note text default null) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  insert into public.researcher_assignment_history(page_id, researcher_id, prev_status, due_date, removed_by)
    select ra.page_id, ra.researcher_id, ra.status::text, ra.due_date, auth.uid()
    from public.researcher_assignments ra where ra.researcher_id = p_researcher and ra.page_id = any(p_pages)
  on conflict (page_id, researcher_id) do update
    set prev_status = excluded.prev_status, due_date = excluded.due_date, removed_at = now(), removed_by = excluded.removed_by, hidden = false;
  get diagnostics n = row_count;
  if n = 0 then return 0; end if;
  delete from public.researcher_assignments where researcher_id = p_researcher and page_id = any(p_pages);
  perform public.rs_push(p_researcher, 'pages_removed', n || ' page' || case when n = 1 then ' was' else 's were' end || ' taken back by your admin',
    jsonb_build_object('preview', coalesce(nullif(btrim(p_note), ''), 'Your notes on them stay visible under "Previous pages", locked.')));
  return n;
end $$;

-- take back and hide in one step
create or replace function public.take_back_pages_hidden(p_researcher uuid, p_pages uuid[], p_note text default null) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  insert into public.researcher_assignment_history(page_id, researcher_id, prev_status, due_date, removed_by, hidden)
    select ra.page_id, ra.researcher_id, ra.status::text, ra.due_date, auth.uid(), true
    from public.researcher_assignments ra where ra.researcher_id = p_researcher and ra.page_id = any(p_pages)
  on conflict (page_id, researcher_id) do update
    set prev_status = excluded.prev_status, due_date = excluded.due_date, removed_at = now(), removed_by = excluded.removed_by, hidden = true;
  get diagnostics n = row_count;
  if n = 0 then return 0; end if;
  delete from public.researcher_assignments where researcher_id = p_researcher and page_id = any(p_pages);
  perform public.rs_push(p_researcher, 'pages_removed', n || ' page' || case when n = 1 then ' was' else 's were' end || ' taken back by your admin',
    jsonb_build_object('preview', coalesce(nullif(btrim(p_note), ''), 'They are no longer in your list.')));
  return n;
end $$;

-- hide or show pages that were taken back earlier
create or replace function public.set_history_hidden(p_researcher uuid, p_pages uuid[], p_hidden boolean) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  update public.researcher_assignment_history set hidden = p_hidden
    where researcher_id = p_researcher and page_id = any(p_pages) and hidden is distinct from p_hidden;
  get diagnostics n = row_count;
  return n;
end $$;

commit;
notify pgrst, 'reload schema';
