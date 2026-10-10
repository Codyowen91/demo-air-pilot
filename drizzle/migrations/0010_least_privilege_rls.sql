-- Tenant column immutability on every operational table
CREATE OR REPLACE FUNCTION public.guard_tenant_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.business_id IS DISTINCT FROM OLD.business_id THEN
    RAISE EXCEPTION '%.business_id cannot be changed', TG_TABLE_NAME USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['appointments','availability_slots','escalations','follow_ups','leads','messages','notifications','services','business_rules','audit_log'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS guard_tenant_%1$s ON public.%1$I', t);
    EXECUTE format('CREATE TRIGGER guard_tenant_%1$s BEFORE UPDATE ON public.%1$I FOR EACH ROW EXECUTE FUNCTION public.guard_tenant_immutable()', t);
  END LOOP;
END $$;

-- Real conversations are permanent history (also blocks cascade loss of their messages)
CREATE OR REPLACE FUNCTION public.guard_conversation_delete() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT OLD.is_simulation THEN RAISE EXCEPTION 'Real conversations cannot be deleted' USING ERRCODE = 'check_violation'; END IF;
  RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS guard_conversation_delete ON public.conversations;
CREATE TRIGGER guard_conversation_delete BEFORE DELETE ON public.conversations FOR EACH ROW EXECUTE FUNCTION public.guard_conversation_delete();

-- A lead tied to real conversation/escalation history cannot be deleted
CREATE OR REPLACE FUNCTION public.guard_lead_delete() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.conversations WHERE lead_id = OLD.id AND NOT is_simulation)
     OR EXISTS (SELECT 1 FROM public.escalations WHERE lead_id = OLD.id AND NOT is_simulation) THEN
    RAISE EXCEPTION 'Lead with real conversation or escalation history cannot be deleted' USING ERRCODE = 'check_violation';
  END IF;
  RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS guard_lead_delete ON public.leads;
CREATE TRIGGER guard_lead_delete BEFORE DELETE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.guard_lead_delete();

-- DELETE: owner-only everywhere
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['appointments','availability_slots','escalations','follow_ups','leads','messages','notifications'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Members delete" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Owners delete" ON public.%I FOR DELETE TO authenticated USING (public.has_business_role(business_id, ''owner''::public.business_role))', t);
  END LOOP;
END $$;
DROP POLICY IF EXISTS "Members delete" ON public.conversations;
CREATE POLICY "Owners delete simulation conversations" ON public.conversations FOR DELETE TO authenticated
  USING (is_simulation AND public.has_business_role(business_id, 'owner'::public.business_role));

-- Messages are append-only
DROP POLICY IF EXISTS "Members update" ON public.messages;

-- Appointments are created only through book_slot (security definer)
DROP POLICY IF EXISTS "Members insert" ON public.appointments;

-- Availability is schedule configuration: owner-only writes
DROP POLICY IF EXISTS "Members insert" ON public.availability_slots;
DROP POLICY IF EXISTS "Members update" ON public.availability_slots;
CREATE POLICY "Owners insert" ON public.availability_slots FOR INSERT TO authenticated WITH CHECK (public.has_business_role(business_id, 'owner'::public.business_role));
CREATE POLICY "Owners update" ON public.availability_slots FOR UPDATE TO authenticated
  USING (public.has_business_role(business_id, 'owner'::public.business_role)) WITH CHECK (public.has_business_role(business_id, 'owner'::public.business_role));