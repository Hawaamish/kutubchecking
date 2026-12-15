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
commit;
