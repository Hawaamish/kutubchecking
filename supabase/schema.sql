-- Research Space database script. Paste all of it into Supabase > SQL Editor and press Run. Safe to run again.

-- ################ update ################
-- =====================================================================================
-- Research Space: database update.
-- Run ONCE in Supabase > SQL Editor (paste everything, press Run). Safe to run again.
-- Adds: projects + revisions, page filters for the inbox, tag/assignment notifications,
--       top/bottom callouts, the admin's sender email, and small low-data queries.
-- =====================================================================================

-- ---------- helpers ----------
create or replace function public.rs_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role::text = 'admin' and active)
$$;

-- ---------- projects (one set of pages) and revisions (a batch is one revision) ----------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
alter table public.projects enable row level security;
drop policy if exists projects_read on public.projects;
create policy projects_read on public.projects for select to authenticated using (true);
drop policy if exists projects_admin on public.projects;
create policy projects_admin on public.projects for all to authenticated using (public.rs_is_admin()) with check (public.rs_is_admin());

alter table public.batches add column if not exists project_id uuid references public.projects(id) on delete set null;
alter table public.batches add column if not exists revision int not null default 1;

-- every existing batch becomes its own project, revision 1
do $$
declare b record; pid uuid;
begin
  for b in select id, name from public.batches where project_id is null loop
    insert into public.projects(name) values (b.name) returning id into pid;
    update public.batches set project_id = pid, revision = 1 where id = b.id;
  end loop;
end $$;
create unique index if not exists batches_project_revision_uq on public.batches(project_id, revision) where project_id is not null;

create or replace function public.create_project(p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pid uuid; bid uuid; nm text := nullif(btrim(p_name), '');
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  if nm is null then raise exception 'Give the project a name'; end if;
  insert into public.projects(name) values (nm) returning id into pid;
  insert into public.batches(name, project_id, revision) values (nm, pid, 1) returning id into bid;
  return jsonb_build_object('project_id', pid, 'batch_id', bid);
end $$;

create or replace function public.create_revision(p_project uuid, p_name text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare n int; pn text; bid uuid;
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  select name into pn from public.projects where id = p_project;
  if pn is null then raise exception 'Project not found'; end if;
  select coalesce(max(revision), 0) + 1 into n from public.batches where project_id = p_project;
  insert into public.batches(name, project_id, revision)
    values (coalesce(nullif(btrim(p_name), ''), pn || ' v' || n), p_project, n) returning id into bid;
  return bid;
end $$;

-- the same page number in every revision of the project (page number is the link)
create or replace function public.page_revisions(p_page uuid)
returns table(page_id uuid, batch_id uuid, batch_name text, revision int, page_number int, callouts_total int, callouts_open int)
language sql stable set search_path = public as $$
  select p.id, b.id, b.name::text, b.revision, p.page_number::int,
    (select count(*) from public.callouts c where c.page_id = p.id and c.deleted_at is null)::int,
    (select count(*) from public.callouts c where c.page_id = p.id and c.deleted_at is null and c.status::text <> 'resolved')::int
  from public.pages src
  join public.batches sb on sb.id = src.batch_id and sb.project_id is not null
  join public.batches b on b.project_id = sb.project_id
  join public.pages p on p.batch_id = b.id and p.page_number = src.page_number
  where src.id = p_page
  order by b.revision
$$;

-- copy researcher / reviewer assignments from the previous revision, matched by page number
create or replace function public.rs_copy_assignments(p_table text, p_from uuid, p_to uuid) returns int
language plpgsql security definer set search_path = public as $$
declare cols text; sel text; n int;
begin
  select string_agg(quote_ident(column_name), ',' order by ordinal_position),
         string_agg(case when column_name = 'page_id' then 'np.id'
                         when column_name = 'status' and p_table = 'researcher_assignments' then '''assigned'''
                         else 'src.' || quote_ident(column_name) end, ',' order by ordinal_position)
    into cols, sel
  from information_schema.columns
  where table_schema = 'public' and table_name = p_table
    and (column_name = 'page_id' or (is_nullable = 'NO' and column_default is null and is_generated = 'NEVER' and is_identity = 'NO'));
  if cols is null then return 0; end if;
  execute format('insert into public.%I (%s) select %s from public.%I src
                  join public.pages op on op.id = src.page_id and op.batch_id = $1
                  join public.pages np on np.batch_id = $2 and np.page_number = op.page_number
                  on conflict do nothing', p_table, cols, sel, p_table) using p_from, p_to;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.rs_copy_assignments(text, uuid, uuid) from public, anon, authenticated;

create or replace function public.carry_over_assignments(p_batch uuid) returns int
language plpgsql security definer set search_path = public as $$
declare prev uuid; n int := 0;
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  select b0.id into prev from public.batches b
    join public.batches b0 on b0.project_id = b.project_id and b0.revision < b.revision
    where b.id = p_batch order by b0.revision desc limit 1;
  if prev is null then return 0; end if;
  n := public.rs_copy_assignments('researcher_assignments', prev, p_batch);
  begin
    n := n + public.rs_copy_assignments('reviewer_assignments', prev, p_batch);
  exception when undefined_table then null;
  end;
  return n;
end $$;

-- ---------- callouts can sit above and below the page ----------
do $$
declare r record; kind text; typ text;
begin
  select data_type, udt_name into kind, typ from information_schema.columns
    where table_schema = 'public' and table_name = 'callouts' and column_name = 'side';
  if kind = 'USER-DEFINED' then
    execute format('alter type public.%I add value if not exists %L', typ, 'top');
    execute format('alter type public.%I add value if not exists %L', typ, 'bottom');
  elsif kind is not null then
    for r in select conname from pg_constraint
             where conrelid = 'public.callouts'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%side%' loop
      execute format('alter table public.callouts drop constraint %I', r.conname);
    end loop;
    alter table public.callouts add constraint callouts_side_check check (side is null or side in ('left','right','top','bottom'));
  end if;
end $$;

-- ---------- messages know their page (so a viewer streams only its own page, not every message) ----------
alter table public.messages add column if not exists page_id uuid;
create or replace function public.rs_msg_page() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.page_id is null then select c.page_id into new.page_id from public.callouts c where c.id = new.callout_id; end if;
  return new;
end $$;
drop trigger if exists rs_msg_page on public.messages;
create trigger rs_msg_page before insert on public.messages for each row execute function public.rs_msg_page();
alter table public.messages disable trigger user;
update public.messages m set page_id = c.page_id from public.callouts c where c.id = m.callout_id and m.page_id is null;
alter table public.messages enable trigger user;
create index if not exists messages_page_idx on public.messages(page_id);
create index if not exists messages_callout_idx on public.messages(callout_id, created_at desc);

-- ---------- in-app notifications: someone tags you, or assigns you a thread ----------
create or replace function public.rs_notify_mentions() returns trigger
language plpgsql security definer set search_path = public as $$
declare tid text; pid uuid; pn text; cn text; who text; prev text;
begin
  if new.deleted_at is not null or new.mentions is null or jsonb_typeof(to_jsonb(new.mentions)) <> 'array' then return new; end if;
  select pg.id, pg.page_number::text, c.number::text into pid, pn, cn
    from public.callouts c join public.pages pg on pg.id = c.page_id where c.id = new.callout_id;
  select coalesce(nullif(btrim(full_name), ''), email) into who from public.profiles where id = new.author_id;
  prev := left(coalesce(new.body_text, ''), 140);
  for tid in select jsonb_array_elements_text(to_jsonb(new.mentions)) loop
    if tid::uuid is distinct from new.author_id
       and exists (select 1 from public.profiles p where p.id = tid::uuid and p.active)
       and not exists (select 1 from public.notifications n where n.user_id = tid::uuid and n.kind::text = 'mention' and n.payload->>'message_id' = new.id::text) then
      insert into public.notifications(user_id, kind, title, payload)
      values (tid::uuid, 'mention', coalesce(who, 'Someone') || ' tagged you · page ' || coalesce(pn, '?') || ' · note ' || coalesce(cn, '?'),
              jsonb_build_object('message_id', new.id, 'callout_id', new.callout_id, 'page_id', pid, 'page_number', pn, 'preview', prev));
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists rs_notify_mentions on public.messages;
create trigger rs_notify_mentions after insert on public.messages for each row execute function public.rs_notify_mentions();

create or replace function public.rs_notify_assign() returns trigger
language plpgsql security definer set search_path = public as $$
declare pn text; who text;
begin
  if new.assigned_to is not null and new.assigned_to is distinct from old.assigned_to and new.assigned_to is distinct from auth.uid() then
    select pg.page_number::text into pn from public.pages pg where pg.id = new.page_id;
    select coalesce(nullif(btrim(full_name), ''), email) into who from public.profiles where id = auth.uid();
    insert into public.notifications(user_id, kind, title, payload)
    values (new.assigned_to, 'assigned', coalesce(who, 'Someone') || ' assigned you a thread · page ' || coalesce(pn, '?') || ' · note ' || new.number,
            jsonb_build_object('callout_id', new.id, 'page_id', new.page_id, 'page_number', pn, 'preview', left(coalesce(new.body_text, ''), 140)));
  end if;
  return new;
end $$;
drop trigger if exists rs_notify_assign on public.callouts;
create trigger rs_notify_assign after update of assigned_to on public.callouts for each row execute function public.rs_notify_assign();

-- ---------- the inbox: one short row per thread, computed on the server ----------
do $$
begin
  execute $f$
    create or replace function public.rs_my_pages() returns setof uuid language sql stable security definer set search_path = public as $b$
      select ra.page_id from public.reviewer_assignments ra
      where coalesce(to_jsonb(ra)->>'reviewer_id', to_jsonb(ra)->>'user_id', to_jsonb(ra)->>'profile_id') = auth.uid()::text
    $b$ $f$;
exception when others then
  execute $f$ create or replace function public.rs_my_pages() returns setof uuid language sql stable as $b$ select null::uuid where false $b$ $f$;
end $$;

create or replace function public.inbox_threads(p_ids uuid[] default null, p_limit int default 300, p_before timestamptz default null)
returns table(id uuid, page_id uuid, batch_id uuid, author_id uuid, number int, body_text text, status text, assigned_to uuid,
              admin_edited_at timestamptz, updated_at timestamptz, created_at timestamptz,
              page_number int, batch_name text, revision int, project_name text,
              last_id uuid, last_author uuid, last_text text, last_at timestamptz, reply_count int,
              mentions_me boolean, unread boolean, mine_page boolean, total_unread bigint)
language sql stable set search_path = public as $$
  with base as (
    select c.id, c.page_id, pg.batch_id, c.author_id, c.number::int as number, left(coalesce(c.body_text, ''), 240) as body_text,
           c.status::text as status, c.assigned_to, c.admin_edited_at, c.updated_at, c.created_at,
           pg.page_number::int as page_number, b.name::text as batch_name, b.revision as revision, pr.name::text as project_name,
           lm.id as last_id, lm.author_id as last_author, left(coalesce(lm.body_text, ''), 200) as last_text, lm.created_at as last_at,
           coalesce(rc.n, 0) as reply_count,
           exists (select 1 from public.messages m where m.callout_id = c.id and m.deleted_at is null
                   and jsonb_typeof(to_jsonb(m.mentions)) = 'array' and to_jsonb(m.mentions) @> to_jsonb(auth.uid()::text)) as mentions_me,
           ((lm.id is not null and lm.author_id is distinct from auth.uid() and (tr.last_read_at is null or lm.created_at > tr.last_read_at))
            or (lm.id is null and c.assigned_to = auth.uid() and (tr.last_read_at is null or tr.last_read_at < timestamptz '1971-01-01'))) as unread,
           (c.page_id in (select public.rs_my_pages())) as mine_page
    from public.callouts c
    join public.pages pg on pg.id = c.page_id
    left join public.batches b on b.id = pg.batch_id
    left join public.projects pr on pr.id = b.project_id
    left join lateral (select m.id, m.author_id, m.body_text, m.created_at from public.messages m
                       where m.callout_id = c.id and m.deleted_at is null order by m.created_at desc limit 1) lm on true
    left join lateral (select count(*)::int as n from public.messages m where m.callout_id = c.id and m.deleted_at is null) rc on true
    left join public.thread_reads tr on tr.callout_id = c.id and tr.user_id = auth.uid()
    where c.deleted_at is null
      and ((p_ids is null and (c.assigned_to is not null or lm.id is not null)) or c.id = any(p_ids))
  )
  select base.id, base.page_id, base.batch_id, base.author_id, base.number, base.body_text, base.status, base.assigned_to,
         base.admin_edited_at, base.updated_at, base.created_at, base.page_number, base.batch_name, base.revision, base.project_name,
         base.last_id, base.last_author, base.last_text, base.last_at, base.reply_count, base.mentions_me, base.unread, base.mine_page,
         (select count(*) from base x where x.unread) as total_unread
  from base
  where p_before is null or coalesce(base.last_at, base.updated_at) < p_before
  order by coalesce(base.last_at, base.updated_at) desc
  limit p_limit
$$;

create or replace function public.inbox_unread() returns int
language sql stable set search_path = public as $$
  select count(*)::int from public.callouts c
  left join public.thread_reads tr on tr.callout_id = c.id and tr.user_id = auth.uid()
  where c.deleted_at is null and (
    exists (select 1 from (select m.author_id, m.created_at from public.messages m
                           where m.callout_id = c.id and m.deleted_at is null order by m.created_at desc limit 1) lm
            where lm.author_id is distinct from auth.uid() and (tr.last_read_at is null or lm.created_at > tr.last_read_at))
    or (not exists (select 1 from public.messages m where m.callout_id = c.id and m.deleted_at is null)
        and c.assigned_to = auth.uid() and (tr.last_read_at is null or tr.last_read_at < timestamptz '1971-01-01')))
$$;

create or replace function public.mark_all_threads_read() returns int
language plpgsql set search_path = public as $$
declare n int;
begin
  insert into public.thread_reads(user_id, callout_id, last_read_at)
  select auth.uid(), c.id, now() from public.callouts c
  where c.deleted_at is null and (c.assigned_to = auth.uid() or exists (select 1 from public.messages m where m.callout_id = c.id))
  on conflict (user_id, callout_id) do update set last_read_at = excluded.last_read_at;
  get diagnostics n = row_count;
  return n;
end $$;

-- admin tab badge: three counts in one small request
create or replace function public.admin_counts() returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'edits', (select count(*) from public.edit_requests where status::text = 'pending'),
    'passwords', (select count(*) from public.password_requests where status::text = 'pending'),
    'submitted', (select count(*) from public.notifications where user_id = auth.uid() and kind::text = 'page_submitted' and read_at is null))
$$;

-- ---------- the sender address for password emails (set by the admin in Tools > Email) ----------
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
drop policy if exists app_settings_admin on public.app_settings;
create policy app_settings_admin on public.app_settings for all to authenticated using (public.rs_is_admin()) with check (public.rs_is_admin());

create or replace function public.get_mail_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.rs_is_admin() then coalesce((select value from public.app_settings where key = 'mail'), '{}'::jsonb) else null end
$$;

create or replace function public.set_mail_settings(p_from_email text, p_from_name text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.rs_is_admin() then raise exception 'Only an admin can do this'; end if;
  if p_from_email is null or p_from_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address'; end if;
  insert into public.app_settings(key, value, updated_at)
  values ('mail', jsonb_build_object('from_email', lower(btrim(p_from_email)), 'from_name', nullif(btrim(coalesce(p_from_name, '')), '')), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;

-- =====================================================================================
-- AFTER RUNNING THIS: the "manage-user" edge function must read the sender (see README, section EMAIL).
-- The old "notify-tag" edge function is no longer used and can be deleted (alerts are in-app only).
-- =====================================================================================
commit;

-- ################ update2 ################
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
commit;

-- ################ feedback ################
-- Researcher feedback to the admin inbox.
-- Run ONCE in Supabase > SQL Editor, AFTER update2.sql. Safe to run again.

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  researcher_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  category text not null default 'suggestion' check (category in ('suggestion', 'problem', 'question', 'other')),
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
alter table public.feedback enable row level security;
grant select, insert, update on public.feedback to authenticated;

drop policy if exists feedback_insert on public.feedback;
create policy feedback_insert on public.feedback for insert to authenticated
  with check (researcher_id = auth.uid() and resolved_at is null
    and exists (select 1 from public.profiles where id = auth.uid() and active));
drop policy if exists feedback_read on public.feedback;
create policy feedback_read on public.feedback for select to authenticated
  using (public.rs_is_admin() or researcher_id = auth.uid());
drop policy if exists feedback_admin on public.feedback;
create policy feedback_admin on public.feedback for update to authenticated
  using (public.rs_is_admin()) with check (public.rs_is_admin());

-- allow the new notification kind (only needed when "kind" is an enum type)
do $$
declare kind text; typ text;
begin
  select data_type, udt_name into kind, typ from information_schema.columns
    where table_schema = 'public' and table_name = 'notifications' and column_name = 'kind';
  if kind = 'USER-DEFINED' then
    execute format('alter type public.%I add value if not exists %L', typ, 'feedback');
  end if;
end $$;

-- every active admin gets an in-app alert
create or replace function public.rs_notify_feedback() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record; who text;
begin
  select coalesce(nullif(full_name, ''), email) into who from public.profiles where id = new.researcher_id;
  for a in select id from public.profiles where role::text = 'admin' and active loop
    perform public.rs_push(a.id, 'feedback', 'Feedback from ' || coalesce(who, 'a researcher'),
      jsonb_build_object('feedback_id', new.id, 'preview', left(new.message, 140)));
  end loop;
  return new;
end $$;
drop trigger if exists rs_notify_feedback on public.feedback;
create trigger rs_notify_feedback after insert on public.feedback for each row execute function public.rs_notify_feedback();

-- admin tab badge: now also counts open feedback
create or replace function public.admin_counts() returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'edits', (select count(*) from public.edit_requests where status::text = 'pending'),
    'passwords', (select count(*) from public.password_requests where status::text = 'pending'),
    'submitted', (select count(*) from public.notifications where user_id = auth.uid() and kind::text = 'page_submitted' and read_at is null),
    'feedback', (select count(*) from public.feedback where resolved_at is null))
$$;
commit;

-- ################ update3 ################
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
commit;

-- ################ update4 ################
-- Live pen ink for reviewers. Run after update3.sql. Safe to run again.
do $$ begin
  alter publication supabase_realtime add table public.ink_layers;
exception when duplicate_object then null;
end $$;
commit;

-- ################ update5 ################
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
commit;

-- ################ update6 ################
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
commit;

-- ################ update7 ################
-- Speed: indexes for the lookups the app makes most. Safe to run again. Changes no data.
create index if not exists marks_page_author_idx       on public.marks(page_id, author_id);
create index if not exists callouts_page_idx           on public.callouts(page_id);
create index if not exists callouts_assigned_idx       on public.callouts(assigned_to) where deleted_at is null;
create index if not exists notifications_user_idx      on public.notifications(user_id, created_at desc);
create index if not exists ra_researcher_idx           on public.researcher_assignments(researcher_id);
create index if not exists pages_batch_number_idx      on public.pages(batch_id, page_number);
commit;

-- ################ update8 ################
-- Voice notes are stored in the existing "attachments" bucket, next to pictures and PDFs.
-- Run this once in Supabase > SQL Editor (safe to run again).
-- It only matters if that bucket limits which file types are allowed: it then also allows the audio types
-- the browsers record (Chrome/Android/desktop: audio/webm or audio/ogg, iPhone/Safari: audio/mp4).
-- If the bucket has no type list, nothing is changed and voice notes already work.
update storage.buckets
set allowed_mime_types = array(select distinct unnest(allowed_mime_types || array['audio/webm','audio/ogg','audio/mp4']))
where id = 'attachments' and allowed_mime_types is not null;
commit;

-- ################ update9 ################
-- 1) "Erase all data" now removes EVERY work table (including feedback, admin messages and usage history) and everything that
--    points at them (TRUNCATE ... CASCADE). People (accounts), the admin code and settings stay. It refuses to run, and rolls
--    back, if it would ever remove an account.
-- 2) Server-side size limits on the storage buckets, so storage cannot grow by accident.
-- Run once in Supabase > SQL Editor (safe to run again). Stored files are removed by the app right after this function returns.

create or replace function public.wipe_all_data(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; t text; tbls text[] := '{}'; skipped text[] := '{}'; before_n bigint; after_n bigint;
  names text[] := array['notifications', 'thread_reads', 'attachments', 'messages', 'callouts', 'marks', 'ink_layers', 'edit_requests',
                        'researcher_assignment_history', 'researcher_assignments', 'reviewer_assignments', 'pages', 'batches', 'projects',
                        'audit_log', 'password_requests', 'feedback', 'admin_messages', 'usage_daily'];
begin
  r := public.rs_confirm_admin(p_code);
  if not (r->>'ok')::boolean then return r; end if;
  select count(*) into before_n from public.profiles;
  foreach t in array names loop
    if to_regclass('public.' || t) is not null then tbls := tbls || t; end if;
  end loop;
  begin
    execute 'truncate table ' || (select string_agg('public.' || quote_ident(x), ', ') from unnest(tbls) x) || ' restart identity cascade';
  exception when others then
    foreach t in array tbls loop
      begin
        execute format('delete from public.%I', t);
      exception when others then
        skipped := skipped || (t || ': ' || sqlerrm);
      end;
    end loop;
  end;
  select count(*) into after_n from public.profiles;
  if after_n <> before_n then raise exception 'Erase cancelled: it would have removed accounts'; end if;
  return jsonb_build_object('ok', true, 'skipped', to_jsonb(skipped));
end $$;

-- storage caps (a file above the limit is refused by Supabase itself)
update storage.buckets set file_size_limit = 3145728 where id = 'pages';
update storage.buckets set file_size_limit = 5242880 where id = 'attachments';
commit;

-- ################ update10 ################
-- Dual role: a reviewer can also be marked "Also a researcher" (Admin > People > Edit person). An admin already
-- counts as both and needs no flag. This lets that person add their own notes while reviewing a page, through a
-- new "Researcher mode" button on the page toolbar: the page then looks exactly like it does for a researcher,
-- and shows only the notes they themselves wrote (never anyone else's). A plain reviewer (without the flag) is
-- unchanged: review only, no notes of their own. Run once in Supabase > SQL Editor (safe to run again).

alter table public.profiles add column if not exists also_researcher boolean not null default false;

-- a reviewer may write their own marks/callouts/ink only while flagged "also a researcher"; an admin keeps full
-- access; a plain researcher keeps needing an unlocked assignment for that page (unchanged)
create or replace function public.rs_can_edit(p_page uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from public.profiles where id = auth.uid() and role::text = 'reviewer') then
      exists (select 1 from public.profiles where id = auth.uid() and also_researcher)
    when exists (select 1 from public.profiles where id = auth.uid() and role::text = 'researcher') then
      exists (select 1 from public.researcher_assignments ra where ra.page_id = p_page and ra.researcher_id = auth.uid() and not ra.locked)
    else true
  end
$$;

-- the guard above only NARROWS access down; it cannot grant it by itself. Until now only a researcher ever wrote
-- a brand new mark/callout/ink row, so the original insert/update rule on these tables only ever let a
-- researcher write their own (author_id = you). This adds the missing permission for an admin, or a reviewer
-- flagged "also a researcher", to write their own rows too. It changes nothing for a plain researcher or reviewer.
do $$
declare t text;
begin
  foreach t in array array['marks', 'callouts', 'ink_layers'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists rs_dual_ins on public.%I', t);
      execute format('drop policy if exists rs_dual_upd on public.%I', t);
      execute format($f$create policy rs_dual_ins on public.%I for insert to authenticated with check (
        author_id = auth.uid() and (
          exists (select 1 from public.profiles where id = auth.uid() and role::text = 'admin')
          or exists (select 1 from public.profiles where id = auth.uid() and role::text = 'reviewer' and also_researcher)
        ))$f$, t);
      execute format($f$create policy rs_dual_upd on public.%I for update to authenticated using (
        author_id = auth.uid() and (
          exists (select 1 from public.profiles where id = auth.uid() and role::text = 'admin')
          or exists (select 1 from public.profiles where id = auth.uid() and role::text = 'reviewer' and also_researcher)
        )) with check (
        author_id = auth.uid() and (
          exists (select 1 from public.profiles where id = auth.uid() and role::text = 'admin')
          or exists (select 1 from public.profiles where id = auth.uid() and role::text = 'reviewer' and also_researcher)
        ))$f$, t);
    end if;
  end loop;
end $$;

-- the actual block was this database's private.guard_callout() trigger: it only ever let a reviewer (or an
-- admin who has not confirmed their code) change status/assignment fields on a callout, never the note text,
-- regardless of who wrote it. This adds one allowance: editing YOUR OWN callout as an admin, or as a reviewer
-- flagged "also a researcher", is now treated the same as a researcher editing their own note. Editing someone
-- ELSE's note is completely unchanged: a reviewer still cannot touch its text, and an admin still needs the
-- confirmed code first. Everything below is copied from the existing function with that one addition.
create or replace function private.guard_callout()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  r text := private.my_role();
  wf text[] := array['status','assigned_to','assigned_by','assigned_at','due_at','resolved_by','resolved_at','updated_at'];
  content_changed boolean;
  own_research boolean := old.author_id = auth.uid() and (
    r = 'admin' or (r = 'reviewer' and exists (select 1 from public.profiles where id = auth.uid() and also_researcher))
  );
begin
  if auth.uid() is null then return new; end if;
  if r is null then raise exception 'Not allowed'; end if;
  if new.id is distinct from old.id or new.page_id is distinct from old.page_id
     or new.author_id is distinct from old.author_id then
    raise exception 'Immutable fields cannot change';
  end if;
  new.updated_at := now();
  content_changed := new.body is distinct from old.body or new.body_text is distinct from old.body_text
                     or new.deleted_at is distinct from old.deleted_at;

  if r = 'researcher' or own_research then
    if (to_jsonb(new) - array['body','body_text','dir','side','pos','mark_id','snapshot_path','number','deleted_at','updated_at'])
       is distinct from
       (to_jsonb(old) - array['body','body_text','dir','side','pos','mark_id','snapshot_path','number','deleted_at','updated_at']) then
      raise exception 'Not allowed';
    end if;
    if content_changed and exists (select 1 from public.messages m where m.callout_id = old.id) then
      raise exception 'This callout is locked';
    end if;
    if new.deleted_at is distinct from old.deleted_at then
      insert into public.content_history(entity, entity_id, page_id, old_data, changed_by, reason)
      values ('callout', old.id, old.page_id, to_jsonb(old), auth.uid(), 'deleted by researcher');
    end if;

  elsif r = 'reviewer' or (r = 'admin' and not private.admin_unlocked()) then
    if (to_jsonb(new) - wf) is distinct from (to_jsonb(old) - wf) then
      raise exception 'Locked: only an admin with a confirmed code can edit this callout';
    end if;
    if new.assigned_to is distinct from old.assigned_to then
      if new.assigned_to is not null and not exists
         (select 1 from public.profiles where id = new.assigned_to and active and role in ('admin','reviewer')) then
        raise exception 'Threads can only be assigned to reviewers or admins';
      end if;
      new.assigned_by := case when new.assigned_to is null then null else auth.uid() end;
      new.assigned_at := case when new.assigned_to is null then null else now() end;
    end if;
    if new.status is distinct from old.status then
      if new.status = 'resolved' then
        new.resolved_by := auth.uid(); new.resolved_at := now();
      else
        new.resolved_by := null; new.resolved_at := null;
      end if;
    end if;

  elsif r = 'admin' then  -- unlocked admin
    if content_changed then
      new.admin_edited_by := auth.uid(); new.admin_edited_at := now();
      insert into public.content_history(entity, entity_id, page_id, old_data, changed_by, reason)
      values ('callout', old.id, old.page_id, to_jsonb(old), auth.uid(), 'admin edit');
    end if;
    if new.status is distinct from old.status then
      if new.status = 'resolved' then new.resolved_by := auth.uid(); new.resolved_at := now();
      else new.resolved_by := null; new.resolved_at := null; end if;
    end if;
  end if;
  return new;
end $function$;
commit;

-- ################ update11 ################
-- A note (callout) whose thread already has a reply is "in review". The researcher can no longer delete it
-- (or the mark it hangs from), so reviewers never lose the thing they are discussing. Run once in
-- Supabase > SQL Editor (safe to run again).

-- 1. which of my notes on this page are in review (used by the app to show the "In review" tag and stop the delete)
create or replace function public.callouts_in_review(p_page uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(c.id), '{}')
  from public.callouts c
  where c.page_id = p_page and c.deleted_at is null and c.author_id = auth.uid()
    and exists (select 1 from public.messages m where m.callout_id = c.id)
$$;
revoke all on function public.callouts_in_review(uuid) from public, anon;
grant execute on function public.callouts_in_review(uuid) to authenticated;

-- 2. a mark cannot be removed while one of its notes is in review (otherwise the note would vanish with it)
create or replace function public.rs_guard_mark_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.deleted_at is not null and old.deleted_at is null
     and (old.author_id = auth.uid() or private.my_role() = 'researcher')
     and exists (select 1 from public.callouts c join public.messages m on m.callout_id = c.id
                 where c.mark_id = old.id and c.deleted_at is null) then
    raise exception 'This note is in review';
  end if;
  return new;
end $$;
drop trigger if exists rs_guard_mark_review on public.marks;
create trigger rs_guard_mark_review before update of deleted_at on public.marks
  for each row execute function public.rs_guard_mark_review();

-- 3. same rule for the note itself, with a clearer message (this replaces only the wording "This callout is locked")
create or replace function public.rs_guard_callout_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.deleted_at is not null and old.deleted_at is null
     and (old.author_id = auth.uid() or private.my_role() = 'researcher')
     and exists (select 1 from public.messages m where m.callout_id = old.id) then
    raise exception 'This note is in review';
  end if;
  return new;
end $$;
drop trigger if exists rs_guard_callout_review on public.callouts;
create trigger rs_guard_callout_review before update of deleted_at on public.callouts
  for each row execute function public.rs_guard_callout_review();
