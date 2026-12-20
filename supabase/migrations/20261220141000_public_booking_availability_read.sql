GRANT SELECT ON public.booking_availability_schedules TO anon;
GRANT SELECT ON public.booking_availability_slots TO anon;

CREATE POLICY "public can read schedules for active event types"
  ON public.booking_availability_schedules FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.booking_event_type_hosts h
      JOIN public.booking_event_types e ON e.id = h.event_type_id
      WHERE h.schedule_id = booking_availability_schedules.id
        AND e.is_active = true
    )
  );

CREATE POLICY "public can read slots for active event types"
  ON public.booking_availability_slots FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.booking_availability_schedules s
      JOIN public.booking_event_type_hosts h ON h.schedule_id = s.id
      JOIN public.booking_event_types e ON e.id = h.event_type_id
      WHERE s.id = booking_availability_slots.schedule_id
        AND e.is_active = true
    )
  );
