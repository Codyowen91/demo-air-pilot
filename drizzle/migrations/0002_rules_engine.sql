ALTER TABLE public.services ADD COLUMN IF NOT EXISTS price_max numeric;
COMMENT ON COLUMN public.services.price_max IS 'Upper bound of an approved price range; NULL means base_price is a fixed price.';
UPDATE public.services SET price_max = 520 WHERE name = 'Duct cleaning' AND base_price = 450 AND price_max IS NULL;

ALTER TABLE public.business_rules ADD COLUMN IF NOT EXISTS keywords text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.business_rules ADD COLUMN IF NOT EXISTS action text NOT NULL DEFAULT 'escalate';
COMMENT ON COLUMN public.business_rules.keywords IS 'Trigger phrases; the deterministic rules engine matches a rule only when one of these appears in the customer message.';
UPDATE public.business_rules SET keywords = ARRAY['no cooling','no ac','ac stopped','ac not working','ac is not working','ac died','not cooling','no air conditioning'] WHERE description = 'No cooling with indoor temp above 85°F' AND keywords = '{}';
UPDATE public.business_rules SET keywords = ARRAY['no heat','heat stopped','heater stopped','furnace stopped','furnace not working','not heating','freezing'] WHERE description = 'No heat with outdoor temp below 32°F' AND keywords = '{}';
UPDATE public.business_rules SET keywords = ARRAY['leak','leaking','water on the floor','flooding','dripping water'] WHERE description = 'Water leaking from HVAC equipment' AND keywords = '{}';
UPDATE public.business_rules SET keywords = ARRAY['infant','newborn','baby','elderly','medical','oxygen','pregnant'] WHERE description = 'Infant, elderly, or medical need in the home' AND keywords = '{}';
UPDATE public.business_rules SET keywords = ARRAY['gas smell','smell gas','smells like gas','carbon monoxide','co alarm','co detector'] WHERE description = 'Gas smell or carbon monoxide alarm' AND keywords = '{}';
UPDATE public.business_rules SET keywords = ARRAY['gas smell near furnace'] WHERE description LIKE 'Demo test rule:%' AND keywords = '{}';

CREATE UNIQUE INDEX IF NOT EXISTS appointments_active_slot_uniq ON public.appointments(slot_id) WHERE slot_id IS NOT NULL AND status <> 'Cancelled';

CREATE OR REPLACE FUNCTION public.book_slot(_business_id uuid, _lead_id uuid, _slot_id uuid, _service_label text, _ends_at timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _slot record; _lead record; _appt uuid; _ref text;
BEGIN
  IF _uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated', 'reason', 'Not signed in'); END IF;
  IF NOT public.is_business_member(_business_id) THEN RETURN jsonb_build_object('ok', false, 'code', 'forbidden', 'reason', 'Not a member of this business'); END IF;
  SELECT * INTO _slot FROM public.availability_slots WHERE id = _slot_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'slot_not_found', 'reason', 'Slot does not exist'); END IF;
  IF _slot.business_id <> _business_id THEN RETURN jsonb_build_object('ok', false, 'code', 'wrong_business', 'reason', 'Slot belongs to a different business'); END IF;
  IF _slot.is_booked THEN RETURN jsonb_build_object('ok', false, 'code', 'slot_unavailable', 'reason', 'Slot is already booked'); END IF;
  IF _slot.starts_at <= now() THEN RETURN jsonb_build_object('ok', false, 'code', 'slot_in_past', 'reason', 'Slot has already started'); END IF;
  IF EXISTS (SELECT 1 FROM public.appointments a WHERE a.business_id = _business_id AND a.status <> 'Cancelled'
             AND a.starts_at < _slot.ends_at AND a.ends_at > _slot.starts_at) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'slot_conflict', 'reason', 'An existing appointment overlaps this slot'); END IF;
  SELECT * INTO _lead FROM public.leads WHERE id = _lead_id AND business_id = _business_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'lead_not_found', 'reason', 'Lead does not exist for this business'); END IF;
  _ref := 'A-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  INSERT INTO public.appointments (business_id, ref_code, lead_id, service_id, slot_id, customer_name, service_label, starts_at, ends_at, status, value, source)
  VALUES (_business_id, _ref, _lead_id, _lead.service_id, _slot_id, _lead.customer_name, COALESCE(NULLIF(_service_label, ''), _lead.service_requested),
          _slot.starts_at, _slot.ends_at, 'Confirmed', COALESCE(_lead.estimated_value, 0), 'Rules engine')
  RETURNING id INTO _appt;
  UPDATE public.availability_slots SET is_booked = true WHERE id = _slot_id;
  UPDATE public.leads SET status = 'Booked' WHERE id = _lead_id;
  INSERT INTO public.audit_log (business_id, actor_user_id, action, entity_type, entity_id, details)
  VALUES (_business_id, _uid, 'rules_book_slot', 'appointment', _appt,
          jsonb_build_object('decision', 'book_slot', 'input', jsonb_build_object('lead_id', _lead_id, 'slot_id', _slot_id),
                             'result', jsonb_build_object('ok', true, 'appointment_id', _appt, 'ref_code', _ref)));
  RETURN jsonb_build_object('ok', true, 'code', 'booked', 'reason', 'Slot booked', 'appointmentId', _appt, 'refCode', _ref);
END $$;
REVOKE ALL ON FUNCTION public.book_slot(uuid, uuid, uuid, text, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.book_slot(uuid, uuid, uuid, text, timestamptz) TO authenticated, service_role;