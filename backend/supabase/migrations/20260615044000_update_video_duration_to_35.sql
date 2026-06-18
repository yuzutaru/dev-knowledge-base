ALTER TABLE public.photographer_media
  DROP CONSTRAINT IF EXISTS video_max_20_seconds;

ALTER TABLE public.photographer_media
  ADD CONSTRAINT video_max_35_seconds
  CHECK (media_type <> 'video' OR duration_ms <= 35000);
