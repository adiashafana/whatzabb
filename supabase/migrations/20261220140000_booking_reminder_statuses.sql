ALTER TABLE public.booking_reminders
  DROP CONSTRAINT IF EXISTS booking_reminders_status_check;

ALTER TABLE public.booking_reminders
  ADD CONSTRAINT booking_reminders_status_check
  CHECK (status IN ('pending', 'queued', 'sending', 'sent', 'failed', 'skipped'));

CREATE INDEX IF NOT EXISTS booking_reminders_due_idx
  ON public.booking_reminders (send_at)
  WHERE status IN ('pending', 'queued');
