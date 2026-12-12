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
