CREATE OR REPLACE FUNCTION public.guard_conversation_internal_state()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  -- sim_state holds Conversation Core internals (version, processing claim, decisions).
  -- Only the trusted server connection may set or change it; direct client writes are rejected.
  IF current_user IN ('authenticated', 'anon') THEN
    IF TG_OP = 'INSERT' AND NEW.sim_state IS DISTINCT FROM '{}'::jsonb THEN
      RAISE EXCEPTION 'Conversation internal state can only be set by the server' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.sim_state IS DISTINCT FROM OLD.sim_state THEN
      RAISE EXCEPTION 'Conversation internal state can only be changed by the server' USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_conversation_internal_state BEFORE INSERT OR UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.guard_conversation_internal_state();