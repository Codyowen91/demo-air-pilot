ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS is_simulation boolean NOT NULL DEFAULT false;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS sim_state jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.conversations DROP CONSTRAINT IF EXISTS conversations_channel_check;
ALTER TABLE public.conversations ADD CONSTRAINT conversations_channel_check CHECK (channel = ANY (ARRAY['Missed call text-back','Web chat','After-hours call','AI simulator']));