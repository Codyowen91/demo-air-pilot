-- ============ Core tenancy ============
CREATE TABLE public.businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  phone text,
  email text,
  address text,
  timezone text NOT NULL DEFAULT 'America/New_York',
  service_area_zips text[] NOT NULL DEFAULT '{}',
  business_hours jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TYPE public.business_role AS ENUM ('owner', 'staff');

CREATE TABLE public.business_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role public.business_role NOT NULL DEFAULT 'staff',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, user_id)
);
CREATE INDEX ON public.business_members(user_id);

CREATE OR REPLACE FUNCTION public.is_business_member(_business_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.business_members
                 WHERE business_id = _business_id AND user_id = auth.uid())
$$;

CREATE OR REPLACE FUNCTION public.has_business_role(_business_id uuid, _role public.business_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.business_members
                 WHERE business_id = _business_id AND user_id = auth.uid() AND role = _role)
$$;

-- ============ Business data ============
CREATE TABLE public.business_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  rule_type text NOT NULL CHECK (rule_type IN ('emergency','pricing','escalation','service_area','general')),
  description text NOT NULL,
  priority int NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL,
  price_label text NOT NULL,
  base_price numeric(10,2),
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.availability_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  is_booked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE TABLE public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  ref_code text NOT NULL,
  customer_name text NOT NULL,
  phone text,
  service_id uuid REFERENCES public.services(id) ON DELETE SET NULL,
  service_requested text NOT NULL,
  zip text,
  urgency text NOT NULL DEFAULT 'Normal' CHECK (urgency IN ('Urgent','High','Normal','Low')),
  status text NOT NULL DEFAULT 'New' CHECK (status IN ('New','Review','Qualified','Booked','Escalated','Closed')),
  estimated_value numeric(10,2) NOT NULL DEFAULT 0,
  received_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, ref_code)
);

CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  ref_code text NOT NULL,
  customer_name text NOT NULL,
  customer_phone text,
  channel text NOT NULL CHECK (channel IN ('Missed call text-back','Web chat','After-hours call')),
  summary text,
  outcome text NOT NULL DEFAULT 'In progress' CHECK (outcome IN ('Booked','Qualified','Escalated','In progress')),
  last_active_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, ref_code)
);

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender text NOT NULL CHECK (sender IN ('customer','ai','staff')),
  body text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.messages(conversation_id, sent_at);

CREATE TABLE public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  ref_code text NOT NULL,
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  service_id uuid REFERENCES public.services(id) ON DELETE SET NULL,
  slot_id uuid REFERENCES public.availability_slots(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  service_label text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  address text,
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Confirmed','Pending','Completed','Cancelled')),
  value numeric(10,2) NOT NULL DEFAULT 0,
  source text NOT NULL DEFAULT 'AI booked' CHECK (source IN ('AI booked','Staff booked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, ref_code)
);

CREATE TABLE public.follow_ups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  lead_id uuid REFERENCES public.leads(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  scheduled_for timestamptz NOT NULL,
  channel text NOT NULL DEFAULT 'sms' CHECK (channel IN ('sms','email','call')),
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Sent','Cancelled')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'info' CHECK (kind IN ('booking','escalation','lead','confirmation','info')),
  tone text NOT NULL DEFAULT 'cobalt' CHECK (tone IN ('emerald','tomato','cobalt')),
  title text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.escalations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  ref_code text NOT NULL,
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  phone text,
  reason text NOT NULL,
  detail text,
  urgency text NOT NULL DEFAULT 'Normal' CHECK (urgency IN ('Urgent','High','Normal','Low')),
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','In progress','Resolved')),
  raised_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (business_id, ref_code)
);

CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  actor_user_id uuid,
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ Grants ============
GRANT SELECT, UPDATE ON public.businesses TO authenticated;
GRANT SELECT ON public.business_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.business_rules, public.services, public.availability_slots, public.leads,
  public.conversations, public.messages, public.appointments, public.follow_ups,
  public.notifications, public.escalations TO authenticated;
GRANT SELECT, INSERT ON public.audit_log TO authenticated;
GRANT ALL ON public.businesses, public.business_members, public.business_rules, public.services,
  public.availability_slots, public.leads, public.conversations, public.messages, public.appointments,
  public.follow_ups, public.notifications, public.escalations, public.audit_log TO service_role;

-- ============ RLS ============
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members view business" ON public.businesses FOR SELECT TO authenticated
  USING (public.is_business_member(id));
CREATE POLICY "Owners update business" ON public.businesses FOR UPDATE TO authenticated
  USING (public.has_business_role(id, 'owner')) WITH CHECK (public.has_business_role(id, 'owner'));

CREATE POLICY "Users view own memberships" ON public.business_members FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['business_rules','services','availability_slots','leads','conversations',
    'messages','appointments','follow_ups','notifications','escalations'] LOOP
    EXECUTE format('CREATE POLICY "Members select" ON public.%I FOR SELECT TO authenticated USING (public.is_business_member(business_id))', t);
    EXECUTE format('CREATE POLICY "Members insert" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_business_member(business_id))', t);
    EXECUTE format('CREATE POLICY "Members update" ON public.%I FOR UPDATE TO authenticated USING (public.is_business_member(business_id)) WITH CHECK (public.is_business_member(business_id))', t);
    EXECUTE format('CREATE POLICY "Members delete" ON public.%I FOR DELETE TO authenticated USING (public.is_business_member(business_id))', t);
  END LOOP;
END $$;

CREATE POLICY "Members view audit" ON public.audit_log FOR SELECT TO authenticated
  USING (public.is_business_member(business_id));
CREATE POLICY "Members write audit" ON public.audit_log FOR INSERT TO authenticated
  WITH CHECK (public.is_business_member(business_id) AND actor_user_id = auth.uid());

-- ============ Demo owner claim ============
-- Lets the first signed-in account become owner of the demo business. After it is claimed, no one else can join.
CREATE OR REPLACE FUNCTION public.claim_demo_business()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _bid uuid; _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT id INTO _bid FROM public.businesses WHERE slug = 'demo-air-hvac';
  IF _bid IS NULL THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.business_members WHERE business_id = _bid AND user_id = _uid) THEN
    RETURN _bid;
  END IF;
  IF EXISTS (SELECT 1 FROM public.business_members WHERE business_id = _bid AND role = 'owner') THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.business_members (business_id, user_id, role) VALUES (_bid, _uid, 'owner');
  INSERT INTO public.audit_log (business_id, actor_user_id, action, entity_type, entity_id)
    VALUES (_bid, _uid, 'owner_claimed_business', 'business', _bid);
  RETURN _bid;
END $$;
REVOKE ALL ON FUNCTION public.claim_demo_business() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_demo_business() TO authenticated;

-- ============ Demo seed: Demo Air HVAC (fictional) ============
INSERT INTO public.businesses (id, slug, name, phone, email, address, service_area_zips, business_hours) VALUES
('00000000-0000-4000-8000-000000000001', 'demo-air-hvac', 'Demo Air HVAC', '(404) 555-0100', 'office@demoairhvac.example',
 '1200 Howell Mill Rd NW, Atlanta, GA 30318',
 ARRAY['30301','30305','30306','30308','30309','30312','30315','30318','30319','30324','30328','30342'],
 '[{"day":"Monday – Friday","time":"7:00 AM – 6:00 PM"},{"day":"Saturday","time":"8:00 AM – 2:00 PM"},{"day":"Sunday","time":"Closed (AI handles calls)"}]'::jsonb);

INSERT INTO public.services (business_id, name, price_label, base_price, sort_order)
SELECT '00000000-0000-4000-8000-000000000001', n, p, b, o FROM (VALUES
 ('AC repair','$95 diagnostic + parts/labor',95,1),
 ('AC tune-up','$129 flat',129,2),
 ('Heating repair','$95 diagnostic + parts/labor',95,3),
 ('Duct cleaning','$450–$520',450,4),
 ('Filter replacement','$120 flat',120,5),
 ('Thermostat install','$275 flat',275,6),
 ('Full system replacement','Custom quote (from $6,500)',6500,7)) v(n,p,b,o);

INSERT INTO public.business_rules (business_id, rule_type, description, priority)
SELECT '00000000-0000-4000-8000-000000000001', 'emergency', d, o FROM (VALUES
 ('No cooling with indoor temp above 85°F',1),
 ('No heat with outdoor temp below 32°F',2),
 ('Gas smell or carbon monoxide alarm',3),
 ('Water leaking from HVAC equipment',4),
 ('Infant, elderly, or medical need in the home',5)) v(d,o);

INSERT INTO public.availability_slots (business_id, starts_at, ends_at, is_booked)
SELECT '00000000-0000-4000-8000-000000000001', date_trunc('day', now()) + (d || ' days')::interval + (h || ' hours')::interval,
       date_trunc('day', now()) + (d || ' days')::interval + ((h+2) || ' hours')::interval, false
FROM generate_series(1,5) d, (VALUES (12),(14),(18)) hrs(h);

INSERT INTO public.leads (business_id, ref_code, customer_name, phone, service_requested, zip, urgency, status, estimated_value, received_at)
SELECT '00000000-0000-4000-8000-000000000001', r, n, ph, s, z, u, st, v, now() - m * interval '1 minute' FROM (VALUES
 ('L-1042','Marcus Reed','(404) 555-0132','AC not cooling','30301','Urgent','Review',1850,12),
 ('L-1041','Priya Nair','(404) 555-0188','No heat','30324','High','Qualified',2400,38),
 ('L-1040','Leo Whitman','(770) 555-0104','Duct cleaning','30308','Normal','Booked',480,60),
 ('L-1039','Dana Cole','(678) 555-0161','Filter change','30315','Low','New',120,120),
 ('L-1038','Noah Patel','(404) 555-0148','AC not cooling','30309','Urgent','Escalated',1400,180),
 ('L-1037','Grace Kim','(770) 555-0177','Heating repair','30342','High','Escalated',850,240),
 ('L-1036','Ben Carter','(678) 555-0112','Filter replacement','30319','Low','Booked',120,300),
 ('L-1035','Maria Reyes','(404) 555-0134','AC tune-up','30306','Normal','Qualified',350,360),
 ('L-1034','David Kim','(770) 555-0189','Furnace rattling','30328','High','Review',620,1500),
 ('L-1033','Sandra Osei','(678) 555-0145','Thermostat install','30312','Normal','Closed',275,1560),
 ('L-1032','Tom Bradley','(404) 555-0120','Water heater flush','30318','Low','New',190,1620),
 ('L-1031','Alicia Fuentes','(770) 555-0156','Full system quote','30305','High','Qualified',6800,2880)
) v(r,n,ph,s,z,u,st,v,m);

INSERT INTO public.conversations (business_id, lead_id, ref_code, customer_name, customer_phone, channel, summary, outcome, last_active_at)
SELECT '00000000-0000-4000-8000-000000000001', (SELECT id FROM public.leads WHERE ref_code = lr), r, n, ph, ch, s, o, now() - m * interval '1 minute' FROM (VALUES
 ('C-208','L-1035','Maria Reyes','(404) 555-0134','Missed call text-back','Wants an AC tune-up this weekend.','Qualified',3),
 ('C-207','L-1034','David Kim','(770) 555-0189','After-hours call','Furnace making a loud rattling noise; asked about cost.','In progress',60),
 ('C-206','L-1038','Noah Patel','(404) 555-0148','Missed call text-back','AC not cooling with a newborn at home — flagged as emergency.','Escalated',180),
 ('C-205','L-1040','Leo Whitman','(770) 555-0104','Web chat','Booked a duct cleaning for Friday afternoon.','Booked',1440)
) v(r,lr,n,ph,ch,s,o,m);

INSERT INTO public.messages (business_id, conversation_id, sender, body, sent_at)
SELECT '00000000-0000-4000-8000-000000000001', c.id, v.sender, v.body, c.last_active_at - v.back * interval '1 minute'
FROM (VALUES
 ('C-208','customer','Hi, I called earlier — I''d like to book an AC tune-up this weekend if possible.',2),
 ('C-208','ai','Hi Maria, this is the Demo Air HVAC assistant. Happy to help! I have Saturday at 9 AM or 1 PM open — which works best for you?',2),
 ('C-208','customer','Saturday at 9 works great.',0),
 ('C-208','ai','Perfect — I''ve noted Saturday at 9 AM for an AC tune-up at your address in 30306. Our standard tune-up is $129. Can you confirm your street address?',0),
 ('C-207','customer','My furnace is making a loud rattling noise. What''s the cost to fix it?',3),
 ('C-207','ai','Thanks for reaching out, David. Rattling is often a loose blower panel or motor mount. A diagnostic visit is $95, which is applied to the repair if you proceed. Would you like me to schedule one?',2),
 ('C-207','customer','Maybe. How soon could someone come out?',0),
 ('C-207','ai','We have openings tomorrow at 10 AM and 2 PM in the 30328 area. Shall I hold one for you?',0),
 ('C-206','customer','Our AC stopped cooling and we have a 3-week-old baby. It''s 89° inside.',0),
 ('C-206','ai','I''m sorry, Noah — that sounds urgent. Given the indoor temperature and a newborn at home, I''m flagging this as an emergency and alerting the on-call technician right now. Someone will call you within 15 minutes.',0),
 ('C-205','customer','How much is a whole-house duct cleaning?',5),
 ('C-205','ai','Hi Leo! Whole-house duct cleaning for a typical home in 30308 runs $450–$520 depending on vent count. Would you like a firm quote scheduled?',5),
 ('C-205','customer','Sure, Friday afternoon if you have it.',1),
 ('C-205','ai','Done — Friday between 1 and 4 PM. You''ll get a confirmation text shortly. Anything else I can help with?',0)
) v(cr, sender, body, back)
JOIN public.conversations c ON c.ref_code = v.cr;

INSERT INTO public.appointments (business_id, ref_code, lead_id, service_id, customer_name, service_label, starts_at, ends_at, address, status, value, source)
SELECT '00000000-0000-4000-8000-000000000001', r, (SELECT id FROM public.leads WHERE ref_code = lr),
  (SELECT id FROM public.services WHERE name = sn), n, sl,
  date_trunc('day', now()) + d * interval '1 day' + h * interval '1 hour',
  date_trunc('day', now()) + d * interval '1 day' + (h + len) * interval '1 hour',
  a, st, v, src FROM (VALUES
 ('A-330','L-1035','AC tune-up','Maria Reyes','AC tune-up',2,13,2,'814 Myrtle St NE, 30306','Confirmed',129,'AI booked'),
 ('A-329','L-1040','Duct cleaning','Leo Whitman','Duct cleaning',1,17,3,'22 Peachtree Hills Ave, 30308','Confirmed',480,'AI booked'),
 ('A-328','L-1036','Filter replacement','Ben Carter','Filter replacement',1,14,2,'3011 North Druid Hills Rd, 30319','Confirmed',120,'AI booked'),
 ('A-327','L-1041','Heating repair','Priya Nair','Heating diagnostic',4,12,2,'910 Lenox Park Blvd, 30324','Pending',95,'AI booked'),
 ('A-326','L-1031','Full system replacement','Alicia Fuentes','Full system estimate',5,18,2,'77 Peachtree Pl NW, 30305','Pending',6800,'Staff booked'),
 ('A-325','L-1033','Thermostat install','Sandra Osei','Thermostat install',-1,13,2,'455 Memorial Dr SE, 30312','Completed',275,'AI booked')
) v(r,lr,sn,n,sl,d,h,len,a,st,v,src);

INSERT INTO public.escalations (business_id, ref_code, lead_id, conversation_id, customer_name, phone, reason, detail, urgency, status, raised_at)
SELECT '00000000-0000-4000-8000-000000000001', r, (SELECT id FROM public.leads WHERE ref_code = lr),
  (SELECT id FROM public.conversations WHERE ref_code = cr), n, ph, rs, dt, u, st, now() - m * interval '1 minute' FROM (VALUES
 ('E-41','L-1038','C-206','Noah Patel','(404) 555-0148','Emergency: no cooling, newborn at home','Indoor temp 89°F. AI flagged as emergency per emergency rules and promised a callback within 15 minutes.','Urgent','Open',180),
 ('E-40','L-1037',NULL,'Grace Kim','(770) 555-0177','Pricing question outside approved range','Customer asked for a discount on a compressor replacement. AI does not have approved pricing authority and escalated for a human quote.','High','In progress',1440),
 ('E-39','L-1042',NULL,'Marcus Reed','(404) 555-0132','Customer requested a human','Customer asked twice to speak with a person about a recurring AC issue from a prior visit.','High','Open',12),
 ('E-38',NULL,NULL,'Ron Delgado','(678) 555-0199','Address outside service area','ZIP 30080 is outside the configured service area. Customer asked whether an exception is possible.','Normal','Resolved',2880)
) v(r,lr,cr,n,ph,rs,dt,u,st,m);

INSERT INTO public.follow_ups (business_id, lead_id, scheduled_for, channel, status, note)
SELECT '00000000-0000-4000-8000-000000000001', (SELECT id FROM public.leads WHERE ref_code = lr), now() + h * interval '1 hour', 'sms', 'Pending', nt FROM (VALUES
 ('L-1034',4,'Check if David wants to hold a diagnostic slot'),
 ('L-1039',24,'Remind Dana about filter change pricing'),
 ('L-1032',24,'Offer a water heater flush appointment')
) v(lr,h,nt);

INSERT INTO public.notifications (business_id, kind, tone, title, created_at)
SELECT '00000000-0000-4000-8000-000000000001', k, t, ti, now() - m * interval '1 minute' FROM (VALUES
 ('booking','emerald','AI booked Duct Cleaning with Leo Whitman',2),
 ('escalation','tomato','Escalated frozen AC line for review',9),
 ('lead','cobalt','New lead from (404) 555-0117',14),
 ('confirmation','emerald','Maria Reyes confirmed Saturday tune-up',31)
) v(k,t,ti,m);
