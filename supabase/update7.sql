-- Speed: indexes for the lookups the app makes most. Safe to run again. Changes no data.
create index if not exists marks_page_author_idx       on public.marks(page_id, author_id);
create index if not exists callouts_page_idx           on public.callouts(page_id);
create index if not exists callouts_assigned_idx       on public.callouts(assigned_to) where deleted_at is null;
create index if not exists notifications_user_idx      on public.notifications(user_id, created_at desc);
create index if not exists ra_researcher_idx           on public.researcher_assignments(researcher_id);
create index if not exists pages_batch_number_idx      on public.pages(batch_id, page_number);
