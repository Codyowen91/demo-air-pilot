ALTER TABLE public.business_rules
  ADD COLUMN condition_type text NOT NULL DEFAULT 'none',
  ADD COLUMN condition_value numeric,
  ADD COLUMN context_keywords text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.business_rules ADD CONSTRAINT business_rules_condition_type_check
  CHECK (condition_type IN ('none','indoor_temp_above','indoor_temp_below','outdoor_temp_above','outdoor_temp_below'));
ALTER TABLE public.business_rules ADD CONSTRAINT business_rules_condition_value_check
  CHECK (condition_type = 'none' OR condition_value IS NOT NULL);
COMMENT ON COLUMN public.business_rules.condition_type IS 'Required stated condition (°F) in addition to a trigger keyword; none = keyword alone suffices';
COMMENT ON COLUMN public.business_rules.context_keywords IS 'If non-empty, at least one of these must also appear for the rule to apply';