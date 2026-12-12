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
