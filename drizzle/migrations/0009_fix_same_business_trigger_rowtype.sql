CREATE OR REPLACE FUNCTION public.enforce_same_business()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE j jsonb := to_jsonb(NEW); ref record; _b uuid; _sim boolean;
BEGIN
  FOR ref IN SELECT * FROM (VALUES
      ('leads','service_id','services'),
      ('appointments','lead_id','leads'), ('appointments','service_id','services'), ('appointments','slot_id','availability_slots'),
      ('conversations','lead_id','leads'),
      ('messages','conversation_id','conversations'),
      ('escalations','lead_id','leads'), ('escalations','conversation_id','conversations'),
      ('follow_ups','lead_id','leads'), ('follow_ups','conversation_id','conversations')
    ) AS t(tbl, col, target) WHERE t.tbl = TG_TABLE_NAME
  LOOP
    IF j->>ref.col IS NOT NULL THEN
      EXECUTE format('SELECT business_id FROM public.%I WHERE id = $1', ref.target) INTO _b USING (j->>ref.col)::uuid;
      IF _b IS DISTINCT FROM NEW.business_id THEN
        RAISE EXCEPTION '%.% must reference a % row of the same business', TG_TABLE_NAME, ref.col, ref.target USING ERRCODE = 'foreign_key_violation';
      END IF;
    END IF;
  END LOOP;
  IF TG_TABLE_NAME = 'escalations' AND j->>'conversation_id' IS NOT NULL THEN
    SELECT is_simulation INTO _sim FROM public.conversations WHERE id = (j->>'conversation_id')::uuid;
    IF _sim IS DISTINCT FROM NEW.is_simulation THEN
      RAISE EXCEPTION 'Escalation simulation flag must match its conversation' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $function$;