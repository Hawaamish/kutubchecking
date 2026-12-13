-- Live pen ink for reviewers. Run after update3.sql. Safe to run again.
do $$ begin
  alter publication supabase_realtime add table public.ink_layers;
exception when duplicate_object then null;
end $$;
