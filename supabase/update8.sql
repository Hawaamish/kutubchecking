-- Voice notes are stored in the existing "attachments" bucket, next to pictures and PDFs.
-- Run this once in Supabase > SQL Editor (safe to run again).
-- It only matters if that bucket limits which file types are allowed: it then also allows the audio types
-- the browsers record (Chrome/Android/desktop: audio/webm or audio/ogg, iPhone/Safari: audio/mp4).
-- If the bucket has no type list, nothing is changed and voice notes already work.
update storage.buckets
set allowed_mime_types = array(select distinct unnest(allowed_mime_types || array['audio/webm','audio/ogg','audio/mp4']))
where id = 'attachments' and allowed_mime_types is not null;
