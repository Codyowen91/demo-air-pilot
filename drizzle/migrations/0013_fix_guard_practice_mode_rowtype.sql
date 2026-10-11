CREATE OR REPLACE FUNCTION public.guard_practice_mode()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _lsim boolean; _csim boolean; j jsonb := to_jsonb(NEW); o jsonb; _nsim boolean := (to_jsonb(NEW)->>'is_simulation')::boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN o := to_jsonb(OLD); END IF;
  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME IN ('leads','appointments') AND (j->'is_simulation') IS DISTINCT FROM (o->'is_simulation') THEN
    RAISE EXCEPTION '%.is_simulation cannot be changed', TG_TABLE_NAME USING ERRCODE = 'check_violation';
  END IF;
  IF j->>'lead_id' IS NOT NULL THEN
    SELECT is_simulation INTO _lsim FROM public.leads WHERE id = (j->>'lead_id')::uuid;
  END IF;
  IF TG_TABLE_NAME = 'appointments' THEN
    IF TG_OP = 'INSERT' THEN
      NEW := jsonb_populate_record(NEW, jsonb_build_object('is_simulation', coalesce(_lsim, false)));
    ELSIF (j->>'lead_id') IS DISTINCT FROM (o->>'lead_id') AND j->>'lead_id' IS NOT NULL AND _lsim IS DISTINCT FROM (o->>'is_simulation')::boolean THEN
      RAISE EXCEPTION 'Appointment cannot be moved between practice and real leads' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF TG_TABLE_NAME IN ('conversations','escalations') THEN
    IF _lsim IS NOT NULL AND _lsim IS DISTINCT FROM _nsim THEN
      RAISE EXCEPTION '% practice/real mode must match its lead', TG_TABLE_NAME USING ERRCODE = 'check_violation';
    END IF;
  ELSIF TG_TABLE_NAME = 'follow_ups' AND j->>'conversation_id' IS NOT NULL AND _lsim IS NOT NULL THEN
    SELECT is_simulation INTO _csim FROM public.conversations WHERE id = (j->>'conversation_id')::uuid;
    IF _csim IS DISTINCT FROM _lsim THEN
      RAISE EXCEPTION 'Follow-up lead and conversation must share practice/real mode' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;