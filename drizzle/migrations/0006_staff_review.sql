ALTER TABLE public.escalations
  ADD COLUMN kind text NOT NULL DEFAULT 'escalation' CHECK (kind IN ('escalation','staff_follow_up')),
  ADD COLUMN is_emergency boolean NOT NULL DEFAULT false,
  ADD COLUMN is_simulation boolean NOT NULL DEFAULT false,
  ADD COLUMN rule_id uuid,
  ADD COLUMN trigger_message text,
  ADD COLUMN decision jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN collected jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN resolution_note text,
  ADD COLUMN resolved_by uuid,
  ADD COLUMN reviewed_at timestamptz;

ALTER TABLE public.escalations DROP CONSTRAINT IF EXISTS escalations_status_check;
UPDATE public.escalations SET status = 'New' WHERE status = 'Open';
UPDATE public.escalations SET status = 'In Review' WHERE status = 'In progress';
UPDATE public.escalations SET kind = 'staff_follow_up' WHERE reason LIKE 'AI receptionist unavailable%';
UPDATE public.escalations SET resolution_note = 'Resolved before staff review notes were introduced.' WHERE status = 'Resolved' AND resolution_note IS NULL;
ALTER TABLE public.escalations ALTER COLUMN status SET DEFAULT 'New';
ALTER TABLE public.escalations ADD CONSTRAINT escalations_status_check CHECK (status IN ('New','In Review','In Progress','Resolved'));

-- Historical fields are read-only; only the staff workflow fields may change, along a fixed path.
CREATE OR REPLACE FUNCTION public.guard_escalation_update()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE _work text := CASE WHEN OLD.kind = 'staff_follow_up' THEN 'In Progress' ELSE 'In Review' END;
BEGIN
  IF NEW.business_id IS DISTINCT FROM OLD.business_id OR NEW.ref_code IS DISTINCT FROM OLD.ref_code
     OR NEW.kind IS DISTINCT FROM OLD.kind OR NEW.reason IS DISTINCT FROM OLD.reason
     OR NEW.detail IS DISTINCT FROM OLD.detail OR NEW.urgency IS DISTINCT FROM OLD.urgency
     OR NEW.raised_at IS DISTINCT FROM OLD.raised_at OR NEW.is_emergency IS DISTINCT FROM OLD.is_emergency
     OR NEW.is_simulation IS DISTINCT FROM OLD.is_simulation OR NEW.rule_id IS DISTINCT FROM OLD.rule_id
     OR NEW.trigger_message IS DISTINCT FROM OLD.trigger_message OR NEW.decision IS DISTINCT FROM OLD.decision
     OR NEW.collected IS DISTINCT FROM OLD.collected OR NEW.customer_name IS DISTINCT FROM OLD.customer_name
     OR NEW.phone IS DISTINCT FROM OLD.phone
     OR (NEW.lead_id IS DISTINCT FROM OLD.lead_id AND NEW.lead_id IS NOT NULL)
     OR (NEW.conversation_id IS DISTINCT FROM OLD.conversation_id AND NEW.conversation_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Historical escalation fields are read-only' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.status = 'Resolved' THEN
    IF NEW.status <> 'Resolved' OR NEW.resolution_note IS DISTINCT FROM OLD.resolution_note
       OR NEW.resolved_at IS DISTINCT FROM OLD.resolved_at OR NEW.resolved_by IS DISTINCT FROM OLD.resolved_by THEN
      RAISE EXCEPTION 'A resolved record cannot be reopened or changed' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.status = OLD.status THEN
    IF NEW.resolution_note IS DISTINCT FROM OLD.resolution_note OR NEW.resolved_at IS DISTINCT FROM OLD.resolved_at
       OR NEW.resolved_by IS DISTINCT FROM OLD.resolved_by OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at THEN
      RAISE EXCEPTION 'Workflow fields change only with a status change' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF NOT ((OLD.status = 'New' AND NEW.status = _work) OR (OLD.status = _work AND NEW.status = 'Resolved')) THEN
    RAISE EXCEPTION 'Invalid status change: % to %', OLD.status, NEW.status USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.status = 'Resolved' THEN
    IF NEW.resolution_note IS NULL OR length(btrim(NEW.resolution_note)) < 5 THEN
      RAISE EXCEPTION 'A resolution note (at least 5 characters) is required' USING ERRCODE = 'check_violation';
    END IF;
    NEW.resolution_note := left(btrim(NEW.resolution_note), 1000);
    NEW.resolved_at := now(); NEW.resolved_by := auth.uid(); NEW.reviewed_at := OLD.reviewed_at;
  ELSE
    IF NEW.resolution_note IS NOT NULL THEN RAISE EXCEPTION 'Resolution note is only set when resolving' USING ERRCODE = 'check_violation'; END IF;
    NEW.reviewed_at := now(); NEW.resolved_at := NULL; NEW.resolved_by := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_escalation_update BEFORE UPDATE ON public.escalations FOR EACH ROW EXECUTE FUNCTION public.guard_escalation_update();

CREATE OR REPLACE FUNCTION public.audit_escalation_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _p text := CASE WHEN NEW.kind = 'staff_follow_up' THEN 'followup' ELSE 'escalation' END;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.audit_log (business_id, actor_user_id, action, entity_type, entity_id, details)
    VALUES (NEW.business_id, auth.uid(), _p || '_status_changed', _p, NEW.id,
            jsonb_build_object('before', OLD.status, 'after', NEW.status, 'is_emergency', NEW.is_emergency));
    IF NEW.status = 'Resolved' THEN
      INSERT INTO public.audit_log (business_id, actor_user_id, action, entity_type, entity_id, details)
      VALUES (NEW.business_id, auth.uid(), _p || '_resolved', _p, NEW.id, jsonb_build_object('resolved_at', NEW.resolved_at));
      INSERT INTO public.audit_log (business_id, actor_user_id, action, entity_type, entity_id, details)
      VALUES (NEW.business_id, auth.uid(), 'resolution_note_added', _p, NEW.id, jsonb_build_object('note_length', length(NEW.resolution_note)));
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER audit_escalation_status AFTER UPDATE ON public.escalations FOR EACH ROW EXECUTE FUNCTION public.audit_escalation_status();

-- Real (non-simulation) escalations can never be deleted; history stays.
CREATE OR REPLACE FUNCTION public.guard_escalation_delete()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT OLD.is_simulation THEN RAISE EXCEPTION 'Escalation history cannot be deleted' USING ERRCODE = 'check_violation'; END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER guard_escalation_delete BEFORE DELETE ON public.escalations FOR EACH ROW EXECUTE FUNCTION public.guard_escalation_delete();

-- Conversation messages are an immutable record.
CREATE OR REPLACE FUNCTION public.guard_message_history()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE _sim boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN RAISE EXCEPTION 'Conversation messages cannot be edited' USING ERRCODE = 'check_violation'; END IF;
  SELECT is_simulation INTO _sim FROM public.conversations WHERE id = OLD.conversation_id;
  IF _sim IS FALSE THEN RAISE EXCEPTION 'Conversation messages cannot be deleted' USING ERRCODE = 'check_violation'; END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER guard_message_history BEFORE UPDATE OR DELETE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.guard_message_history();