-- Add check constraint for video duration limit
ALTER TABLE public.photographer_media
  ADD CONSTRAINT video_max_10_seconds
  CHECK (media_type <> 'video' OR duration_ms <= 10000);
