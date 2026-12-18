CREATE TABLE IF NOT EXISTS public.marketing_leads_archive_20260806 AS
  SELECT ml.*, now() AS archived_at
  FROM public.marketing_leads ml
  WHERE false;

ALTER TABLE public.marketing_leads_archive_20260806 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.marketing_leads_archive_20260806 FROM anon, authenticated;
GRANT ALL ON public.marketing_leads_archive_20260806 TO service_role;

INSERT INTO public.marketing_leads_archive_20260806
SELECT ml.*, now()
FROM public.marketing_leads ml
WHERE ml.work_email = 'amira@acme-test.io';

DELETE FROM public.marketing_leads WHERE work_email = 'amira@acme-test.io';