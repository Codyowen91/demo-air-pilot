ALTER TABLE public.availability_slots ADD COLUMN is_simulation boolean NOT NULL DEFAULT false;
CREATE INDEX availability_slots_business_mode_idx ON public.availability_slots (business_id, is_simulation, starts_at);

CREATE OR REPLACE FUNCTION public.guard_slot_mode()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.is_simulation IS DISTINCT FROM OLD.is_simulation THEN
    RAISE EXCEPTION 'availability_slots.is_simulation cannot be changed' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'INSERT' AND NEW.is_simulation AND current_user IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'Practice slots can only be created by the server' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $function$;
CREATE TRIGGER guard_slot_mode BEFORE INSERT OR UPDATE ON public.availability_slots FOR EACH ROW EXECUTE FUNCTION public.guard_slot_mode();

CREATE OR REPLACE FUNCTION public.book_slot(_business_id uuid, _lead_id uuid, _slot_id uuid, _service_label text, _address text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _uid uuid := auth.uid(); _slot record; _lead record; _appt uuid; _ref text; _addr text := left(btrim(coalesce(_address, '')), 300); _label text;
BEGIN
  IF _uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated', 'reason', 'Not signed in'); END IF;
  IF NOT public.is_business_member(_business_id) THEN RETURN jsonb_build_object('ok', false, 'code', 'forbidden', 'reason', 'Not a member of this business'); END IF;
  IF length(_addr) < 5 THEN RETURN jsonb_build_object('ok', false, 'code', 'address_required', 'reason', 'A customer-provided service address is required before booking'); END IF;
  SELECT * INTO _slot FROM public.availability_slots WHERE id = _slot_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'slot_not_found', 'reason', 'Slot does not exist'); END IF;
  IF _slot.business_id <> _business_id THEN RETURN jsonb_build_object('ok', false, 'code', 'wrong_business', 'reason', 'Slot belongs to a different business'); END IF;
  IF _slot.is_booked THEN RETURN jsonb_build_object('ok', false, 'code', 'slot_unavailable', 'reason', 'Slot is already booked'); END IF;
  IF _slot.starts_at <= now() THEN RETURN jsonb_build_object('ok', false, 'code', 'slot_in_past', 'reason', 'Slot has already started'); END IF;
  IF EXISTS (SELECT 1 FROM public.appointments a WHERE a.business_id = _business_id AND a.status <> 'Cancelled'
             AND a.is_simulation = _slot.is_simulation
             AND a.starts_at < _slot.ends_at AND a.ends_at > _slot.starts_at) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'slot_conflict', 'reason', 'An existing appointment overlaps this slot'); END IF;
  SELECT * INTO _lead FROM public.leads WHERE id = _lead_id AND business_id = _business_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'lead_not_found', 'reason', 'Lead does not exist for this business'); END IF;
  IF _lead.is_simulation IS DISTINCT FROM _slot.is_simulation THEN
    RETURN jsonb_build_object('ok', false, 'code', 'mode_mismatch', 'reason', 'Practice and real records cannot be booked together'); END IF;
  IF EXISTS (SELECT 1 FROM public.appointments a WHERE a.lead_id = _lead_id AND a.status <> 'Cancelled') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'lead_already_booked', 'reason', 'This customer already has an active appointment'); END IF;
  _label := COALESCE(NULLIF(btrim(_service_label), ''), NULLIF(btrim(_lead.service_requested), ''));
  IF _label IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'service_required', 'reason', 'A service is required before booking'); END IF;
  _ref := 'A-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  INSERT INTO public.appointments (business_id, ref_code, lead_id, service_id, slot_id, customer_name, service_label, starts_at, ends_at, address, status, value, source)
  VALUES (_business_id, _ref, _lead_id, _lead.service_id, _slot_id, _lead.customer_name, _label,
          _slot.starts_at, _slot.ends_at, _addr, 'Confirmed', COALESCE(_lead.estimated_value, 0), 'Staff booked')
  RETURNING id INTO _appt;
  UPDATE public.availability_slots SET is_booked = true WHERE id = _slot_id;
  UPDATE public.leads SET status = 'Booked' WHERE id = _lead_id;
  INSERT INTO public.audit_log (business_id, actor_user_id, action, entity_type, entity_id, details)
  VALUES (_business_id, _uid, 'rules_book_slot', 'appointment', _appt,
          jsonb_build_object('decision', 'book_slot', 'input', jsonb_build_object('lead_id', _lead_id, 'slot_id', _slot_id, 'address_provided', true, 'is_simulation', _slot.is_simulation),
                             'result', jsonb_build_object('ok', true, 'appointment_id', _appt, 'ref_code', _ref)));
  RETURN jsonb_build_object('ok', true, 'code', 'booked', 'reason', 'Slot booked', 'appointmentId', _appt, 'refCode', _ref,
                            'startsAt', _slot.starts_at, 'endsAt', _slot.ends_at, 'serviceLabel', _label, 'address', _addr);
END $function$;