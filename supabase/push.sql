-- Phone alerts. Run in Supabase > SQL Editor. Safe to run again.
create extension if not exists pg_net;
create table if not exists public.push_subscriptions(endpoint text primary key, user_id uuid not null references public.profiles(id) on delete cascade, p256dh text not null, auth text not null);
create table if not exists public.push_config(id int primary key default 1, url text not null, secret text not null);
create table if not exists public.admin_messages(id uuid primary key default gen_random_uuid(), researcher_id uuid not null references public.profiles(id) on delete cascade,
  callout_id uuid not null references public.callouts(id) on delete cascade, body text not null check(char_length(body) between 1 and 1000), created_at timestamptz not null default now());
alter table public.push_subscriptions enable row level security;
alter table public.push_config enable row level security;
alter table public.admin_messages enable row level security;
grant select on public.admin_messages to authenticated;
drop policy if exists am_read on public.admin_messages;
create policy am_read on public.admin_messages for select to authenticated using (researcher_id=auth.uid() or public.rs_is_admin());

do $$ declare typ text; k text; begin
  select udt_name into typ from information_schema.columns where table_schema='public' and table_name='notifications' and column_name='kind' and data_type='USER-DEFINED';
  if typ is not null then foreach k in array array['reply','admin_message','reminder'] loop execute format('alter type public.%I add value if not exists %L',typ,k); end loop; end if;
end $$;

create or replace function public.save_push(p_endpoint text,p_p256dh text,p_auth text) returns void language sql security definer set search_path=public as $$
  insert into push_subscriptions values(p_endpoint,auth.uid(),p_p256dh,p_auth)
  on conflict(endpoint) do update set user_id=auth.uid(),p256dh=excluded.p256dh,auth=excluded.auth $$;
create or replace function public.delete_push(p_endpoint text) returns void language sql security definer set search_path=public as $$
  delete from push_subscriptions where endpoint=p_endpoint and user_id=auth.uid() $$;
create or replace function public.push_test() returns void language plpgsql security definer set search_path=public as $$
begin perform rs_push(auth.uid(),'reminder','Phone alerts are on',jsonb_build_object('preview','This phone will now receive alerts.')); end $$;

create or replace function public.send_admin_message(p_callout uuid,p_text text) returns void language plpgsql security definer set search_path=public as $$
declare c record; msg uuid;
begin
  if not coalesce(rs_is_admin(),false) then raise exception 'Only the admin can message researchers'; end if;
  select co.author_id, co.number, co.page_id, pg.page_number into c from callouts co join pages pg on pg.id=co.page_id
    join profiles p on p.id=co.author_id and p.role::text='researcher' and p.active where co.id=p_callout;
  if not found then raise exception 'This note was not written by an active researcher'; end if;
  insert into admin_messages(researcher_id,callout_id,body) values(c.author_id,p_callout,btrim(p_text)) returning id into msg;
  perform rs_push(c.author_id,'admin_message','Message from admin · page '||c.page_number||' · note '||c.number,
    jsonb_build_object('message_id',msg,'callout_id',p_callout,'page_id',c.page_id,'page_number',c.page_number,'note',c.number,'preview',left(btrim(p_text),140)));
end $$;

-- reviewer chat: alert everyone in the thread; a brand new thread alerts the page's reviewers and admins
create or replace function public.rs_notify_reply() returns trigger language plpgsql security definer set search_path=public as $$
declare c record; who text; ids uuid[]; u uuid;
begin
  if not exists(select 1 from profiles where id=new.author_id and role::text in('admin','reviewer')) then return new; end if;
  select co.number,co.assigned_to,co.page_id,pg.page_number into c from callouts co join pages pg on pg.id=co.page_id where co.id=new.callout_id;
  select coalesce(nullif(btrim(full_name),''),email) into who from profiles where id=new.author_id;
  select array_agg(distinct x) into ids from (select author_id x from messages where callout_id=new.callout_id union select c.assigned_to) t where x is not null and x<>new.author_id;
  if ids is null then
    select array_agg(p.id) into ids from profiles p where p.id<>new.author_id and (p.role::text='admin' or exists(select 1 from reviewer_assignments ra where ra.page_id=c.page_id
      and coalesce(to_jsonb(ra)->>'reviewer_id',to_jsonb(ra)->>'user_id',to_jsonb(ra)->>'profile_id')=p.id::text));
  end if;
  for u in select id from profiles where id=any(ids) and active and role::text in('admin','reviewer')
      and not coalesce(to_jsonb(new.mentions) ? id::text,false) loop
    perform rs_push(u,'reply',coalesce(who,'Someone')||' · page '||c.page_number||' · note '||c.number,
      jsonb_build_object('message_id',new.id,'callout_id',new.callout_id,'page_id',c.page_id,'page_number',c.page_number,'preview',coalesce(nullif(left(new.body_text,140),''),'Attachment')));
  end loop;
  return new;
end $$;
drop trigger if exists rs_notify_reply on public.messages;
create trigger rs_notify_reply after insert on public.messages for each row execute function public.rs_notify_reply();

create or replace function public.rs_send_push() returns trigger language plpgsql security definer set search_path=public as $$
declare cfg record;
begin
  select * into cfg from push_config where id=1;
  if found then perform net.http_post(url:=cfg.url, body:=jsonb_build_object('id',new.id),
    headers:=jsonb_build_object('Content-Type','application/json','x-push-secret',cfg.secret)); end if;
  return new;
exception when others then return new;  -- an alert problem never blocks a message
end $$;
drop trigger if exists rs_send_push on public.notifications;
create trigger rs_send_push after insert on public.notifications for each row execute function public.rs_send_push();
notify pgrst,'reload schema';
