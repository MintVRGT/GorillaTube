-- Run this in the Supabase SQL Editor before uploading Shorts.
-- Existing uploads are kept as regular videos.
ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS content_type text NOT NULL DEFAULT 'video';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'videos_content_type_check'
      AND conrelid = 'public.videos'::regclass
  ) THEN
    ALTER TABLE public.videos
      ADD CONSTRAINT videos_content_type_check
      CHECK (content_type IN ('video', 'short'));
  END IF;
END
$$;
