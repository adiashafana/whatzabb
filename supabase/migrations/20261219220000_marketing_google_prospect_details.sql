ALTER TABLE public.google_maps_prospect_ids
  ADD COLUMN IF NOT EXISTS business_name text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS maps_url text,
  ADD COLUMN IF NOT EXISTS rating numeric(2,1),
  ADD COLUMN IF NOT EXISTS rating_count integer,
  ADD COLUMN IF NOT EXISTS scraped_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'google_maps_prospect_ids_rating_check'
      AND conrelid = 'public.google_maps_prospect_ids'::regclass
  ) THEN
    ALTER TABLE public.google_maps_prospect_ids
      ADD CONSTRAINT google_maps_prospect_ids_rating_check
      CHECK (rating IS NULL OR (rating >= 0 AND rating <= 5));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'google_maps_prospect_ids_rating_count_check'
      AND conrelid = 'public.google_maps_prospect_ids'::regclass
  ) THEN
    ALTER TABLE public.google_maps_prospect_ids
      ADD CONSTRAINT google_maps_prospect_ids_rating_count_check
      CHECK (rating_count IS NULL OR rating_count >= 0);
  END IF;
END $$;

GRANT UPDATE ON public.google_maps_prospect_ids TO authenticated;

CREATE INDEX IF NOT EXISTS google_maps_prospect_ids_workspace_created_idx
  ON public.google_maps_prospect_ids (workspace_id, created_at DESC);
