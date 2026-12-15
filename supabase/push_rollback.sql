drop trigger if exists rs_send_push on public.notifications;
drop trigger if exists rs_notify_reply on public.messages;
drop function if exists public.rs_send_push(), public.rs_notify_reply(), public.send_admin_message(uuid,text), public.push_test(), public.save_push(text,text,text), public.delete_push(text);
drop table if exists public.push_subscriptions, public.push_config;
-- admin_messages is kept so nothing written is lost. To remove it too: drop table public.admin_messages;
notify pgrst,'reload schema';
