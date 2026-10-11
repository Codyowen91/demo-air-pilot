ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS is_simulation boolean NOT NULL DEFAULT false;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS is_simulation boolean NOT NULL DEFAULT false;

-- Backfill: practice leads = created by the simulator (L-SIM- refs) or linked only to practice conversations.
UPDATE public.leads l SET is_simulation = true
WHERE (l.ref_code LIKE 'L-SIM%' OR EXISTS (SELECT 1 FROM public.conversations c WHERE c.lead_id = l.id AND c.is_simulation))
  AND NOT EXISTS (SELECT 1 FROM public.conversations c WHERE c.lead_id = l.id AND NOT c.is_simulation)
  AND NOT EXISTS (SELECT 1 FROM public.escalations e WHERE e.lead_id = l.id AND NOT e.is_simulation);
UPDATE public.appointments a SET is_simulation = true FROM public.leads l WHERE l.id = a.lead_id AND l.is_simulation;

CREATE INDEX IF NOT EXISTS leads_business_mode_idx ON public.leads (business_id, is_simulation);
CREATE INDEX IF NOT EXISTS appointments_business_mode_idx ON public.appointments (business_id, is_simulation);

-- Mode is fixed at creation; appointments inherit it from their lead (book_slot unchanged).
CREATE OR REPLACE FUNCTION public.guard_practice_mode()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _lsim boolean; _csim boolean; j jsonb := to_jsonb(NEW);
BEGIN
  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME IN ('leads','appointments') AND NEW.is_simulation IS DISTINCT FROM OLD.is_simulation THEN
    RAISE EXCEPTION '%.is_simulation cannot be changed', TG_TABLE_NAME USING ERRCODE = 'check_violation';
  END IF;
  IF j->>'lead_id' IS NOT NULL THEN
    SELECT is_simulation INTO _lsim FROM public.leads WHERE id = (j->>'lead_id')::uuid;
  END IF;
  IF TG_TABLE_NAME = 'appointments' THEN
    IF TG_OP = 'INSERT' THEN NEW.is_simulation := coalesce(_lsim, false);
    ELSIF NEW.lead_id IS DISTINCT FROM OLD.lead_id AND _lsim IS DISTINCT FROM OLD.is_simulation AND NEW.lead_id IS NOT NULL THEN
      RAISE EXCEPTION 'Appointment cannot be moved between practice and real leads' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF TG_TABLE_NAME IN ('conversations','escalations') THEN
    IF _lsim IS NOT NULL AND _lsim IS DISTINCT FROM NEW.is_simulation THEN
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

CREATE TRIGGER guard_practice_mode BEFORE INSERT OR UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.guard_practice_mode();
CREATE TRIGGER guard_practice_mode BEFORE INSERT OR UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION public.guard_practice_mode();
CREATE TRIGGER guard_practice_mode BEFORE INSERT OR UPDATE ON public.conversations FOR EACH ROW EXECUTE FUNCTION public.guard_practice_mode();
CREATE TRIGGER guard_practice_mode BEFORE INSERT OR UPDATE ON public.escalations FOR EACH ROW EXECUTE FUNCTION public.guard_practice_mode();
CREATE TRIGGER guard_practice_mode BEFORE INSERT OR UPDATE ON public.follow_ups FOR EACH ROW EXECUTE FUNCTION public.guard_practice_mode();

-- Deleting a lead must not silently delete its scheduled follow-ups.
ALTER TABLE public.follow_ups DROP CONSTRAINT follow_ups_lead_id_fkey;
ALTER TABLE public.follow_ups ADD CONSTRAINT follow_ups_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE SET NULL;