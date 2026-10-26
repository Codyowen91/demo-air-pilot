CREATE TABLE public.web_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  submission_id uuid NOT NULL,
  contact_method text NOT NULL CHECK (contact_method IN ('phone','email')),
  contact_value text NOT NULL CHECK (char_length(contact_value) BETWEEN 3 AND 254),
  service_address text NOT NULL CHECK (char_length(service_address) BETWEEN 5 AND 200),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  in_service_area boolean NOT NULL,
  emergency_rule_id uuid,
  notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, submission_id)
);
CREATE INDEX web_inquiries_contact_idx ON public.web_inquiries (business_id, lower(contact_value), created_at DESC);
GRANT SELECT ON public.web_inquiries TO authenticated;
GRANT ALL ON public.web_inquiries TO service_role;
ALTER TABLE public.web_inquiries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read inquiries" ON public.web_inquiries FOR SELECT TO authenticated USING (public.is_business_member(business_id));

-- Public website inquiries: called only by the trusted server after validation and rule checks.
-- Always creates REAL (non-practice) leads. Idempotent per submission_id; de-duplicates the same
-- contact within 10 minutes; caps volume per business per hour.
CREATE OR REPLACE FUNCTION public.submit_web_inquiry(
  _slug text, _submission_id uuid, _name text, _contact_method text, _contact_value text,
  _service text, _zip text, _address text, _description text,
  _in_area boolean, _urgency text, _emergency_rule_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _bid uuid; _ex record; _lead uuid; _ref text; _iid uuid;
BEGIN
  SELECT id INTO _bid FROM businesses WHERE slug = _slug;
  IF _bid IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'unknown_business'); END IF;
  IF _urgency NOT IN ('Urgent','High','Normal','Low') THEN RAISE EXCEPTION 'bad urgency'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('web_inquiry:' || _bid::text));
  SELECT w.id, l.ref_code INTO _ex FROM web_inquiries w LEFT JOIN leads l ON l.id = w.lead_id
   WHERE w.business_id = _bid AND (w.submission_id = _submission_id
      OR (lower(w.contact_value) = lower(_contact_value) AND w.created_at > now() - interval '10 minutes'))
   ORDER BY w.created_at DESC LIMIT 1;
  IF FOUND THEN RETURN jsonb_build_object('ok', true, 'duplicate', true, 'ref_code', _ex.ref_code, 'inquiry_id', _ex.id); END IF;
  IF (SELECT count(*) FROM web_inquiries WHERE business_id = _bid AND created_at > now() - interval '1 hour') >= 30 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'busy');
  END IF;
  _ref := 'L-WEB-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
  INSERT INTO leads (business_id, ref_code, customer_name, phone, service_requested, zip, urgency, status, is_simulation)
  VALUES (_bid, _ref, _name, CASE WHEN _contact_method = 'phone' THEN _contact_value END, _service, _zip, _urgency,
          CASE WHEN _in_area THEN 'New' ELSE 'Review' END, false)
  RETURNING id INTO _lead;
  INSERT INTO web_inquiries (business_id, lead_id, submission_id, contact_method, contact_value, service_address, description, in_service_area, emergency_rule_id)
  VALUES (_bid, _lead, _submission_id, _contact_method, _contact_value, _address, coalesce(_description, ''), _in_area, _emergency_rule_id)
  RETURNING id INTO _iid;
  INSERT INTO notifications (business_id, kind, tone, title)
  VALUES (_bid, 'lead', CASE WHEN _emergency_rule_id IS NOT NULL THEN 'tomato' ELSE 'cobalt' END,
          left('New website inquiry ' || _ref || ' — ' || _service || CASE WHEN _emergency_rule_id IS NOT NULL THEN ' (possible emergency)' ELSE '' END || CASE WHEN NOT _in_area THEN ' (ZIP outside service area)' ELSE '' END, 200));
  RETURN jsonb_build_object('ok', true, 'duplicate', false, 'ref_code', _ref, 'inquiry_id', _iid);
END $$;
REVOKE ALL ON FUNCTION public.submit_web_inquiry(text,uuid,text,text,text,text,text,text,text,boolean,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_web_inquiry(text,uuid,text,text,text,text,text,text,text,boolean,text,uuid) TO service_role;