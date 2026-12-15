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
