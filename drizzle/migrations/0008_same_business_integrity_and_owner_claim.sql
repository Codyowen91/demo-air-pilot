-- One owner per business (invariant) + atomic first-owner demo claim.
CREATE UNIQUE INDEX IF NOT EXISTS business_members_one_owner ON public.business_members (business_id) WHERE role = 'owner';

CREATE OR REPLACE FUNCTION public.claim_demo_business()
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _bid uuid; _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT id INTO _bid FROM public.businesses WHERE slug = 'demo-air-hvac' FOR UPDATE;
  IF _bid IS NULL THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.business_members WHERE business_id = _bid AND user_id = _uid) THEN RETURN _bid; END IF;
  IF EXISTS (SELECT 1 FROM public.business_members WHERE business_id = _bid AND role = 'owner') THEN RETURN NULL; END IF;
  BEGIN
    INSERT INTO public.business_members (business_id, user_id, role) VALUES (_bid, _uid, 'owner');
  EXCEPTION WHEN unique_violation THEN RETURN NULL;
  END;
  INSERT INTO public.audit_log (business_id, actor_user_id, action, entity_type, entity_id)
    VALUES (_bid, _uid, 'owner_claimed_business', 'business', _bid);
  RETURN _bid;
END $function$;

-- Same-business referential integrity (and simulation-mode consistency) for cross-table references.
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
  IF TG_TABLE_NAME = 'escalations' AND NEW.conversation_id IS NOT NULL THEN
    SELECT is_simulation INTO _sim FROM public.conversations WHERE id = NEW.conversation_id;
    IF _sim IS DISTINCT FROM NEW.is_simulation THEN
      RAISE EXCEPTION 'Escalation simulation flag must match its conversation' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $function$;

CREATE TRIGGER same_business_leads BEFORE INSERT OR UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.enforce_same_business();
CREATE TRIGGER same_business_appointments BEFORE INSERT OR UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION public.enforce_same_business();
CREATE TRIGGER same_business_conversations BEFORE INSERT OR UPDATE ON public.conversations FOR EACH ROW EXECUTE FUNCTION public.enforce_same_business();
CREATE TRIGGER same_business_messages BEFORE INSERT OR UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.enforce_same_business();
CREATE TRIGGER same_business_escalations BEFORE INSERT OR UPDATE ON public.escalations FOR EACH ROW EXECUTE FUNCTION public.enforce_same_business();
CREATE TRIGGER same_business_follow_ups BEFORE INSERT OR UPDATE ON public.follow_ups FOR EACH ROW EXECUTE FUNCTION public.enforce_same_business();

-- A conversation's simulation flag is fixed at creation (prevents relabelling real data as simulation, or vice versa).
CREATE OR REPLACE FUNCTION public.guard_conversation_mode()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.is_simulation IS DISTINCT FROM OLD.is_simulation THEN
    RAISE EXCEPTION 'Conversation simulation flag cannot be changed' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.business_id IS DISTINCT FROM OLD.business_id THEN
    RAISE EXCEPTION 'Conversation business cannot be changed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $function$;
CREATE TRIGGER guard_conversation_mode BEFORE UPDATE ON public.conversations FOR EACH ROW EXECUTE FUNCTION public.guard_conversation_mode();