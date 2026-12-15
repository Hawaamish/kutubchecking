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
