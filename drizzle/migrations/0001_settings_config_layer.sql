ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS zip text, ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS requires_quote boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS duration_minutes integer;

-- Owner-only writes for configuration tables (reads stay member-wide)
DROP POLICY IF EXISTS "Members insert" ON public.services;
DROP POLICY IF EXISTS "Members update" ON public.services;
DROP POLICY IF EXISTS "Members delete" ON public.services;
CREATE POLICY "Owners insert services" ON public.services FOR INSERT TO authenticated WITH CHECK (public.has_business_role(business_id, 'owner'));
CREATE POLICY "Owners update services" ON public.services FOR UPDATE TO authenticated USING (public.has_business_role(business_id, 'owner')) WITH CHECK (public.has_business_role(business_id, 'owner'));
CREATE POLICY "Owners delete services" ON public.services FOR DELETE TO authenticated USING (public.has_business_role(business_id, 'owner'));

DROP POLICY IF EXISTS "Members insert" ON public.business_rules;
DROP POLICY IF EXISTS "Members update" ON public.business_rules;
DROP POLICY IF EXISTS "Members delete" ON public.business_rules;
CREATE POLICY "Owners insert rules" ON public.business_rules FOR INSERT TO authenticated WITH CHECK (public.has_business_role(business_id, 'owner'));
CREATE POLICY "Owners update rules" ON public.business_rules FOR UPDATE TO authenticated USING (public.has_business_role(business_id, 'owner')) WITH CHECK (public.has_business_role(business_id, 'owner'));
CREATE POLICY "Owners delete rules" ON public.business_rules FOR DELETE TO authenticated USING (public.has_business_role(business_id, 'owner'));

-- Server-side audit trail for configuration changes
CREATE OR REPLACE FUNCTION public.audit_config_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _before jsonb; _after jsonb; _diff_b jsonb := '{}'; _diff_a jsonb := '{}'; k text; _bid uuid; _area text;
BEGIN
  IF TG_OP = 'DELETE' THEN _before := to_jsonb(OLD); _after := NULL;
  ELSIF TG_OP = 'INSERT' THEN _before := NULL; _after := to_jsonb(NEW);
  ELSE _before := to_jsonb(OLD); _after := to_jsonb(NEW); END IF;
  _bid := COALESCE((_after->>'business_id')::uuid, (_before->>'business_id')::uuid);
  IF TG_TABLE_NAME = 'businesses' THEN _bid := COALESCE((_after->>'id')::uuid, (_before->>'id')::uuid); END IF;
  IF TG_OP = 'UPDATE' THEN
    FOR k IN SELECT jsonb_object_keys(_after) LOOP
      IF k NOT IN ('updated_at','created_at') AND (_before->k) IS DISTINCT FROM (_after->k) THEN
        _diff_b := _diff_b || jsonb_build_object(k, _before->k);
        _diff_a := _diff_a || jsonb_build_object(k, _after->k);
      END IF;
    END LOOP;
    IF _diff_a = '{}'::jsonb THEN RETURN NEW; END IF;
  ELSE
    _diff_b := COALESCE(_before - 'created_at', '{}'); _diff_a := COALESCE(_after - 'created_at', '{}');
  END IF;
  _area := CASE TG_TABLE_NAME
    WHEN 'services' THEN 'services'
    WHEN 'business_rules' THEN 'emergency_rules'
    ELSE CASE WHEN _diff_a ? 'service_area_zips' AND (SELECT count(*) FROM jsonb_object_keys(_diff_a)) = 1 THEN 'service_area'
              WHEN _diff_a ? 'business_hours' AND (SELECT count(*) FROM jsonb_object_keys(_diff_a)) = 1 THEN 'business_hours'
              ELSE 'business_info' END END;
  INSERT INTO public.audit_log (business_id, actor_user_id, action, entity_type, entity_id, details)
  VALUES (_bid, auth.uid(), _area || '_' || lower(TG_OP), TG_TABLE_NAME,
          COALESCE((_after->>'id')::uuid, (_before->>'id')::uuid),
          jsonb_build_object('area', _area, 'before', _diff_b, 'after', _diff_a));
  RETURN COALESCE(NEW, OLD);
END $$;
REVOKE EXECUTE ON FUNCTION public.audit_config_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER audit_businesses AFTER UPDATE ON public.businesses FOR EACH ROW EXECUTE FUNCTION public.audit_config_change();
CREATE TRIGGER audit_services AFTER INSERT OR UPDATE OR DELETE ON public.services FOR EACH ROW EXECUTE FUNCTION public.audit_config_change();
CREATE TRIGGER audit_business_rules AFTER INSERT OR UPDATE OR DELETE ON public.business_rules FOR EACH ROW EXECUTE FUNCTION public.audit_config_change();