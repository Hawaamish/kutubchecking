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
