-- GorillaTube channel profile pictures
alter table public.channels
  add column if not exists avatar_path text;

-- Profile images use the existing public "videos" storage bucket.
-- Existing bucket upload policies should restrict writes to the user's own folder.
-- The browser stores only the object path, never a service-role key.
