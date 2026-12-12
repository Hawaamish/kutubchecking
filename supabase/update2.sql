-- =====================================================================================
-- Research Space: database update 2.
-- Run ONCE in Supabase > SQL Editor (paste everything, press Run), AFTER update.sql. Safe to run again.
-- Adds: due dates, take back / reassign pages (with the researcher's old work kept visible and locked),
--       admin reminders, team cards statistics, and the protected actions that need the admin code
--       (delete page, delete account, erase all data).
-- =====================================================================================

-- ---------- notifications can carry the new kinds ----------
do $$
declare kind text; typ text; r record; k text;
begin
  select data_type, udt_name into kind, typ from information_schema.columns
    where table_schema = 'public' and table_name = 'notifications' and column_name = 'kind';
  if kind = 'USER-DEFINED' then
    foreach k in array array['reminder', 'pages_assigned', 'pages_removed', 'pages_reassigned'] loop
      execute format('alter type public.%I add value if not exists %L', typ, k);
    end loop;
  elsif kind is not null then
    for r in select conname from pg_constraint
             where conrelid = 'public.notifications'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%kind%' loop
      execute format('alter table public.notifications drop constraint %I', r.conname);
    end loop;
  end if;
end $$;

create or replace function public.rs_push(p_user uuid, p_kind text, p_title text, p_payload jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare typ text;
begin
  select format_type(a.atttypid, a.atttypmod) into typ from pg_attribute a
    where a.attrelid = 'public.notifications'::regclass and a.attname = 'kind' and not a.attisdropped;
  execute format('insert into public.notifications(user_id, kind, title, payload) values ($1, $2::%s, $3, $4)', typ)
    using p_user, p_kind, p_title, coalesce(p_payload, '{}'::jsonb);
end $$;
revoke all on function public.rs_push(uuid, text, text, jsonb) from public, anon, authenticated;

-- ---------- the admin code gate for dangerous actions ----------
-- A wrong code is returned as a result (not raised) so the attempt counter of unlock_admin_edit is kept.
create or replace function public.rs_confirm_admin(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  r := to_jsonb(public.unlock_admin_edit(p_code));
  if coalesce((r->>'ok')::boolean, false) then return jsonb_build_object('ok', true); end if;
  return jsonb_build_object('ok', false, 'reason', coalesce(r->>'reason', 'wrong_code'), 'attempts_left', r->'attempts_left');
end $$;
revoke all on function public.rs_confirm_admin(text) from public, anon, authenticated;

create or replace function public.confirm_admin_code(p_code text) returns jsonb
language sql security definer set search_path = public as $$ select public.rs_confirm_admin(p_code) $$;

-- ---------- due dates, locked pages, taken-back pages ----------
alter table public.researcher_assignments add column if not exists due_date date;
alter table public.researcher_assignments add column if not exists locked boolean not null default false;

create table if not exists public.researcher_assignment_history (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id) on delete cascade,
  researcher_id uuid not null references public.profiles(id) on delete cascade,
  prev_status text,
  due_date date,
  removed_at timestamptz not null default now(),
  removed_by uuid,
  unique (page_id, researcher_id)
);
create index if not exists rah_researcher_idx on public.researcher_assignment_history(researcher_id);
alter table public.researcher_assignment_history enable row level security;
drop policy if exists rah_admin on public.researcher_assignment_history;
create policy rah_admin on public.researcher_assignment_history for all to authenticated using (public.rs_is_admin()) with check (public.rs_is_admin());
drop policy if exists rah_own on public.researcher_assignment_history;
create policy rah_own on public.researcher_assignment_history for select to authenticated using (researcher_id = auth.uid());

-- a researcher keeps seeing their own old pages and notes (read only) after the pages are taken back
drop policy if exists rah_pages on public.pages;
create policy rah_pages on public.pages for select to authenticated
  using (exists (select 1 from public.researcher_assignment_history h where h.page_id = pages.id and h.researcher_id = auth.uid()));
do $$
declare t text;
begin
  foreach t in array array['marks', 'callouts', 'ink_layers'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists rah_own_%s on public.%I', t, t);
      execute format('create policy rah_own_%s on public.%I for select to authenticated using (author_id = auth.uid() and exists (select 1 from public.researcher_assignment_history h where h.page_id = %I.page_id and h.researcher_id = auth.uid()))', t, t, t);
    end if;
  end loop;
end $$;
do $$
begin
  execute 'drop policy if exists rah_page_images on storage.objects';
  execute $p$create policy rah_page_images on storage.objects for select to authenticated
    using (bucket_id = 'pages' and exists (select 1 from public.researcher_assignment_history h
           where h.researcher_id = auth.uid() and h.page_id::text = (storage.foldername(name))[1]))$p$;
exception when others then
  raise notice 'Could not add the storage policy for old pages (%). Old pages may show without their image.', sqlerrm;
end $$;

-- a researcher can write to a page only while it is assigned to them and not locked (the lock is also enforced on the server)
create or replace function public.rs_can_edit(p_page uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.profiles where id = auth.uid() and role::text = 'researcher')
      or exists (select 1 from public.researcher_assignments ra where ra.page_id = p_page and ra.researcher_id = auth.uid() and not ra.locked)
$$;
do $$
declare t text;
begin
  foreach t in array array['marks', 'callouts', 'ink_layers'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists rs_guard_ins on public.%I', t);
      execute format('drop policy if exists rs_guard_upd on public.%I', t);
      execute format('drop policy if exists rs_guard_del on public.%I', t);
      execute format('create policy rs_guard_ins on public.%I as restrictive for insert to authenticated with check (public.rs_can_edit(page_id))', t);
      execute format('create policy rs_guard_upd on public.%I as restrictive for update to authenticated using (public.rs_can_edit(page_id)) with check (public.rs_can_edit(page_id))', t);
      execute format('create policy rs_guard_del on public.%I as restrictive for delete to authenticated using (public.rs_can_edit(page_id))', t);
    end if;
  end loop;
end $$;

-- when the admin approves an edit request (status becomes reopened) the lock is lifted too
create or replace function public.rs_ra_unlock() returns trigger
language plpgsql as $$
begin
  if new.status::text = 'reopened' and old.status::text is distinct from 'reopened' then new.locked := false; end if;
  return new;
end $$;
drop trigger if exists rs_ra_unlock on public.researcher_assignments;
create trigger rs_ra_unlock before update of status on public.researcher_assignments for each row execute function public.rs_ra_unlock();

-- ---------- after the admin assigns pages: clear old "taken back" marks and set the optional due date ----------
create or replace function public.after_assign(p_batch uuid, p_from int, p_to int, p_users uuid[], p_due date default null) returns int
language plpgsql security definer set search_path = public as $$
declare u uuid; ids uuid[]; n int := 0; lo int; hi int; cnt int; who text; bn text;
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  select array_agg(id) into ids from public.pages where batch_id = p_batch and page_number between p_from and p_to;
  if ids is null then return 0; end if;
  select name into bn from public.batches where id = p_batch;
  select coalesce(nullif(btrim(full_name), ''), email) into who from public.profiles where id = auth.uid();
  delete from public.researcher_assignment_history where researcher_id = any(p_users) and page_id = any(ids);
  if p_due is not null then
    update public.researcher_assignments set due_date = p_due where researcher_id = any(p_users) and page_id = any(ids);
  end if;
  foreach u in array coalesce(p_users, '{}') loop
    select min(pg.page_number)::int, max(pg.page_number)::int, count(*)::int into lo, hi, cnt
      from public.researcher_assignments ra join public.pages pg on pg.id = ra.page_id
      where ra.researcher_id = u and ra.page_id = any(ids);
    if cnt > 0 then
      perform public.rs_push(u, 'pages_assigned', coalesce(who, 'Your admin') || ' assigned you pages ' || lo || ' to ' || hi,
        jsonb_build_object('preview', cnt || ' page' || case when cnt = 1 then '' else 's' end || ' in ' || coalesce(bn, 'a project')
          || case when p_due is not null then ' · due ' || to_char(p_due, 'DD Mon YYYY') else '' end));
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

create or replace function public.set_due_date(p_researcher uuid, p_pages uuid[], p_due date) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  update public.researcher_assignments set due_date = p_due where researcher_id = p_researcher and page_id = any(p_pages);
  get diagnostics n = row_count;
  if n > 0 then
    perform public.rs_push(p_researcher, 'reminder',
      case when p_due is null then 'Your due date was removed' else 'Due date set: ' || to_char(p_due, 'DD Mon YYYY') end,
      jsonb_build_object('preview', n || ' page' || case when n = 1 then '' else 's' end));
  end if;
  return n;
end $$;

create or replace function public.take_back_pages(p_researcher uuid, p_pages uuid[], p_note text default null) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  insert into public.researcher_assignment_history(page_id, researcher_id, prev_status, due_date, removed_by)
    select ra.page_id, ra.researcher_id, ra.status::text, ra.due_date, auth.uid()
    from public.researcher_assignments ra where ra.researcher_id = p_researcher and ra.page_id = any(p_pages)
  on conflict (page_id, researcher_id) do update
    set prev_status = excluded.prev_status, due_date = excluded.due_date, removed_at = now(), removed_by = excluded.removed_by;
  get diagnostics n = row_count;
  if n = 0 then return 0; end if;
  delete from public.researcher_assignments where researcher_id = p_researcher and page_id = any(p_pages);
  perform public.rs_push(p_researcher, 'pages_removed', n || ' page' || case when n = 1 then ' was' else 's were' end || ' taken back by your admin',
    jsonb_build_object('preview', coalesce(nullif(btrim(p_note), ''), 'Your notes on them stay visible under "Previous pages", locked.')));
  return n;
end $$;

-- give old pages back: kept locked until the admin opens them (p_open = true opens them at once)
create or replace function public.reassign_pages(p_researcher uuid, p_pages uuid[], p_open boolean default false, p_due date default null) returns int
language plpgsql security definer set search_path = public as $$
declare h record; n int := 0;
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  for h in select hh.id, hh.page_id, hh.prev_status, hh.due_date, pg.batch_id, pg.page_number
           from public.researcher_assignment_history hh join public.pages pg on pg.id = hh.page_id
           where hh.researcher_id = p_researcher and hh.page_id = any(p_pages) loop
    execute format('select public.assign_pages(%L, %L, %L, %L, %L)', h.batch_id::text, h.page_number::text, h.page_number::text, '{' || p_researcher::text || '}', 'researcher');
    delete from public.researcher_assignment_history where id = h.id;
    if h.prev_status = 'submitted' then
      update public.researcher_assignments set status = 'reopened' where researcher_id = p_researcher and page_id = h.page_id;
    elsif h.prev_status = 'draft' then
      update public.researcher_assignments set status = 'draft' where researcher_id = p_researcher and page_id = h.page_id;
    end if;
    update public.researcher_assignments set locked = not p_open, due_date = coalesce(p_due, h.due_date)
      where researcher_id = p_researcher and page_id = h.page_id;
    n := n + 1;
  end loop;
  if n > 0 then
    perform public.rs_push(p_researcher, 'pages_reassigned', n || ' earlier page' || case when n = 1 then ' was' else 's were' end || ' given back to you',
      jsonb_build_object('preview', case when p_open then 'Open for editing.' else 'They are locked until your admin opens them.' end));
  end if;
  return n;
end $$;

-- open locked or submitted pages for editing again
create or replace function public.open_pages(p_researcher uuid, p_pages uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  update public.researcher_assignments set status = 'reopened' where researcher_id = p_researcher and page_id = any(p_pages) and status::text = 'submitted';
  update public.researcher_assignments set locked = false where researcher_id = p_researcher and page_id = any(p_pages) and locked;
  select count(*)::int into n from public.researcher_assignments where researcher_id = p_researcher and page_id = any(p_pages);
  if n > 0 then
    perform public.rs_push(p_researcher, 'pages_reassigned', 'Your admin opened ' || n || ' page' || case when n = 1 then '' else 's' end || ' for editing', jsonb_build_object('preview', 'You can edit them again.'));
  end if;
  return n;
end $$;

create or replace function public.unassign_reviewer_pages(p_reviewer uuid, p_pages uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  delete from public.reviewer_assignments ra where ra.page_id = any(p_pages)
    and coalesce(to_jsonb(ra)->>'reviewer_id', to_jsonb(ra)->>'user_id', to_jsonb(ra)->>'profile_id') = p_reviewer::text;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- reminders ----------
create or replace function public.send_reminder(p_users uuid[], p_message text) returns int
language plpgsql security definer set search_path = public as $$
declare u uuid; n int := 0; who text; msg text := nullif(btrim(coalesce(p_message, '')), '');
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  if msg is null then raise exception 'Write a message first'; end if;
  select coalesce(nullif(btrim(full_name), ''), email) into who from public.profiles where id = auth.uid();
  foreach u in array coalesce(p_users, '{}') loop
    if exists (select 1 from public.profiles where id = u and active) then
      perform public.rs_push(u, 'reminder', 'Reminder from ' || coalesce(who, 'your admin'), jsonb_build_object('preview', left(msg, 400), 'from', auth.uid()));
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- ---------- low-data statistics for the team cards ----------
create or replace function public.team_stats()
returns table(user_id uuid, pages int, submitted int, locked int, next_due date, overdue int, history int)
language sql stable set search_path = public as $$
  with a as (
    select ra.researcher_id as uid, count(*)::int as pages,
           count(*) filter (where ra.status::text = 'submitted')::int as submitted,
           count(*) filter (where ra.locked)::int as locked,
           min(ra.due_date) filter (where ra.status::text <> 'submitted' and not ra.locked) as next_due,
           count(*) filter (where ra.due_date < current_date and ra.status::text <> 'submitted' and not ra.locked)::int as overdue
    from public.researcher_assignments ra group by ra.researcher_id),
  h as (select researcher_id as uid, count(*)::int as n from public.researcher_assignment_history group by researcher_id)
  select coalesce(a.uid, h.uid), coalesce(a.pages, 0), coalesce(a.submitted, 0), coalesce(a.locked, 0), a.next_due, coalesce(a.overdue, 0), coalesce(h.n, 0)
  from a full join h on h.uid = a.uid
$$;

create or replace function public.reviewer_stats() returns table(user_id uuid, pages int)
language sql stable set search_path = public as $$
  select coalesce(to_jsonb(ra)->>'reviewer_id', to_jsonb(ra)->>'user_id', to_jsonb(ra)->>'profile_id')::uuid, count(*)::int
  from public.reviewer_assignments ra group by 1
$$;

create or replace function public.page_dues(p_batch uuid default null)
returns table(page_id uuid, due date, pending boolean)
language sql stable set search_path = public as $$
  select ra.page_id, min(ra.due_date), bool_or(ra.status::text <> 'submitted' and not ra.locked)
  from public.researcher_assignments ra join public.pages p on p.id = ra.page_id
  where ra.due_date is not null and (p_batch is null or p.batch_id = p_batch)
  group by ra.page_id
$$;

-- ---------- removing data (all of these need the admin code, checked on the server) ----------
-- Deletes rows and everything that depends on them. p_nullify: columns that merely point at the row (such as "assigned to") are cleared instead.
create or replace function public.rs_purge(p_tbl regclass, p_where text, p_nullify boolean default false, p_path regclass[] default '{}') returns void
language plpgsql security definer set search_path = public as $$
declare fk record; sub text;
begin
  if coalesce(cardinality(p_path), 0) > 10 then raise exception 'The data is linked too deeply to delete safely'; end if;
  for fk in
    select c.conrelid::regclass as child, a.attname as ccol, pa.attname as pcol, a.attnotnull as nn
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    join pg_attribute pa on pa.attrelid = c.confrelid and pa.attnum = c.confkey[1]
    where c.contype = 'f' and c.confrelid = p_tbl and cardinality(c.conkey) = 1 and c.confdeltype in ('a', 'r')
  loop
    sub := format('%I in (select %I from %s where %s)', fk.ccol, fk.pcol, p_tbl, p_where);
    if fk.child = p_tbl then
      if not fk.nn then execute format('update %s set %I = null where %s', fk.child, fk.ccol, sub); end if;
    elsif p_nullify and not fk.nn then
      execute format('update %s set %I = null where %s', fk.child, fk.ccol, sub);
    elsif not (fk.child = any (p_path || p_tbl)) then
      perform public.rs_purge(fk.child, sub, false, p_path || p_tbl);
    end if;
  end loop;
  execute format('delete from %s where %s', p_tbl, p_where);
end $$;
revoke all on function public.rs_purge(regclass, text, boolean, regclass[]) from public, anon, authenticated;

create or replace function public.delete_page(p_page uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  r := public.rs_confirm_admin(p_code);
  if not (r->>'ok')::boolean then return r; end if;
  delete from public.notifications where to_jsonb(payload)->>'page_id' = p_page::text;
  perform public.rs_purge('public.pages'::regclass, format('id = %L', p_page));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.delete_user(p_user uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  r := public.rs_confirm_admin(p_code);
  if not (r->>'ok')::boolean then return r; end if;
  if p_user = auth.uid() then raise exception 'You cannot delete your own account'; end if;
  if not exists (select 1 from public.profiles where id = p_user) and not exists (select 1 from auth.users where id = p_user) then
    raise exception 'That person was not found';
  end if;
  delete from public.notifications where user_id = p_user;
  perform public.rs_purge('public.profiles'::regclass, format('id = %L', p_user), true);
  perform public.rs_purge('auth.users'::regclass, format('id = %L', p_user), true);
  return jsonb_build_object('ok', true);
end $$;

-- Erases the work data: projects, pages, notes, threads, assignments, notifications and logs.
-- People (accounts), the admin code and the settings stay. Page images are removed by the app after this returns.
create or replace function public.wipe_all_data(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; t text; tbls text[] := '{}'; skipped text[] := '{}';
  names text[] := array['notifications', 'thread_reads', 'attachments', 'messages', 'callouts', 'marks', 'ink_layers', 'edit_requests',
                        'researcher_assignment_history', 'researcher_assignments', 'reviewer_assignments', 'pages', 'batches', 'projects',
                        'audit_log', 'password_requests'];
begin
  r := public.rs_confirm_admin(p_code);
  if not (r->>'ok')::boolean then return r; end if;
  foreach t in array names loop
    if to_regclass('public.' || t) is not null then tbls := tbls || t; end if;
  end loop;
  begin
    execute 'truncate table ' || (select string_agg('public.' || quote_ident(x), ', ') from unnest(tbls) x);
  exception when others then
    foreach t in array tbls loop
      begin
        execute format('delete from public.%I', t);
      exception when others then
        skipped := skipped || (t || ': ' || sqlerrm);
      end;
    end loop;
  end;
  return jsonb_build_object('ok', true, 'skipped', to_jsonb(skipped));
end $$;
