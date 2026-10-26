-- Owner-vs-staff / cross-business / tenant-tamper / delete RLS regression.
-- Runs entirely inside a transaction that is rolled back: no data is kept.
-- Run: psql -v ON_ERROR_STOP=1 -f tests/rls/least_privilege.sql
BEGIN;
CREATE TEMP TABLE r(name text, expected text, actual text) ON COMMIT DROP;
GRANT ALL ON r TO authenticated, service_role, anon;

-- Fixtures (as privileged role): staff user on the demo business, a second business B.
CREATE TEMP TABLE fx ON COMMIT DROP AS
SELECT (SELECT business_id FROM business_members WHERE role='owner' LIMIT 1) AS biz,
       (SELECT user_id FROM business_members WHERE role='owner' LIMIT 1) AS owner_id,
       gen_random_uuid() AS staff_id, gen_random_uuid() AS other_biz, gen_random_uuid() AS other_owner;
GRANT SELECT ON fx TO authenticated, service_role, anon;
INSERT INTO business_members(business_id,user_id,role) SELECT biz, staff_id, 'staff' FROM fx;
INSERT INTO businesses(id,slug,name) SELECT other_biz, 'rls-test-'||left(other_biz::text,8), 'RLS Test Biz (fictional)' FROM fx;
INSERT INTO business_members(business_id,user_id,role) SELECT other_biz, other_owner, 'owner' FROM fx;
INSERT INTO leads(id,business_id,ref_code,customer_name,service_requested) SELECT 'aaaaaaaa-0000-4000-8000-000000000001', biz, 'L-RLS1','RLS Lead (fictional)','AC tune-up' FROM fx;
INSERT INTO leads(id,business_id,ref_code,customer_name,service_requested) SELECT 'aaaaaaaa-0000-4000-8000-000000000002', other_biz, 'L-RLS2','Other Lead (fictional)','AC tune-up' FROM fx;
INSERT INTO leads(id,business_id,ref_code,customer_name,service_requested,is_simulation) SELECT 'aaaaaaaa-0000-4000-8000-000000000003', biz, 'L-SIM-RLS3','Practice Lead (fictional)','AC tune-up',true FROM fx;
INSERT INTO follow_ups(id,business_id,lead_id,scheduled_for) SELECT 'ffffffff-0000-4000-8000-000000000001', biz, 'aaaaaaaa-0000-4000-8000-000000000003', '2030-01-08T15:00Z' FROM fx;
INSERT INTO conversations(id,business_id,ref_code,customer_name,channel,is_simulation,lead_id) SELECT 'bbbbbbbb-0000-4000-8000-000000000001', biz,'C-RLS1','Real (fictional)','Web chat',false,'aaaaaaaa-0000-4000-8000-000000000001' FROM fx;
INSERT INTO conversations(id,business_id,ref_code,customer_name,channel,is_simulation) SELECT 'bbbbbbbb-0000-4000-8000-000000000002', biz,'C-RLS2','Sim (fictional)','AI simulator',true FROM fx;
INSERT INTO messages(business_id,conversation_id,sender,body) SELECT biz,'bbbbbbbb-0000-4000-8000-000000000002','customer','hi' FROM fx;
INSERT INTO availability_slots(id,business_id,starts_at,ends_at,is_simulation) SELECT 'cccccccc-0000-4000-8000-000000000001', biz, '2030-01-07T15:00Z','2030-01-07T16:00Z', true FROM fx;
INSERT INTO notifications(id,business_id,title) SELECT 'dddddddd-0000-4000-8000-000000000001', biz, 'RLS test' FROM fx;
INSERT INTO escalations(id,business_id,ref_code,customer_name,reason,is_simulation,conversation_id) SELECT 'eeeeeeee-0000-4000-8000-000000000001', biz,'E-RLS1','Real (fictional)','test',false,'bbbbbbbb-0000-4000-8000-000000000001' FROM fx;

-- t(name, expected, sql): runs sql as the current JWT user; records 'ok:<rows>' or 'err'.
CREATE FUNCTION pg_temp.t(_n text, _exp text, _sql text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE c int;
BEGIN
  BEGIN EXECUTE _sql; GET DIAGNOSTICS c = ROW_COUNT; INSERT INTO r VALUES (_n,_exp,'ok:'||c);
  EXCEPTION WHEN OTHERS THEN INSERT INTO r VALUES (_n,_exp,'err'); END;
END $$;
GRANT EXECUTE ON FUNCTION pg_temp.t(text,text,text) TO authenticated, service_role, anon;

-- ===== WEB INQUIRY (trusted server) =====
SET LOCAL ROLE service_role;
SELECT pg_temp.t('service: web inquiry creates lead', 'ok:1', $q$SELECT 1 WHERE (submit_web_inquiry('demo-air-hvac','99999999-0000-4000-8000-000000000001','Web Test (fictional)','phone','5125550199','AC repair','78701','12 Test St (fictional)','warm air',true,'Normal',NULL)->>'ok')::boolean$q$);
SELECT pg_temp.t('service: web inquiry lead is real, not practice', 'ok:1', $q$SELECT 1 FROM leads l JOIN web_inquiries w ON w.lead_id=l.id WHERE w.submission_id='99999999-0000-4000-8000-000000000001' AND l.is_simulation=false AND l.ref_code LIKE 'L-WEB-%'$q$);
SELECT pg_temp.t('service: web inquiry adds dashboard notification', 'ok:1', $q$SELECT 1 FROM notifications n JOIN leads l ON n.title LIKE '%'||l.ref_code||'%' JOIN web_inquiries w ON w.lead_id=l.id WHERE w.submission_id='99999999-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('service: resubmitting same submission is duplicate', 'ok:1', $q$SELECT 1 WHERE (submit_web_inquiry('demo-air-hvac','99999999-0000-4000-8000-000000000001','Web Test (fictional)','phone','5125550199','AC repair','78701','12 Test St (fictional)','',true,'Normal',NULL)->>'duplicate')::boolean$q$);
SELECT pg_temp.t('service: same contact within 10 min is duplicate', 'ok:1', $q$SELECT 1 WHERE (submit_web_inquiry('demo-air-hvac',gen_random_uuid(),'Web Test (fictional)','phone','5125550199','AC repair','78701','12 Test St (fictional)','',true,'Normal',NULL)->>'duplicate')::boolean$q$);
SELECT pg_temp.t('service: duplicates create no extra lead', 'ok:1', $q$SELECT 1 FROM web_inquiries WHERE contact_value='5125550199' HAVING count(*)=1$q$);
SELECT pg_temp.t('service: unknown business rejected', 'ok:1', $q$SELECT 1 WHERE submit_web_inquiry('no-such-biz',gen_random_uuid(),'x','phone','5125550100','x','78701','12 Test St','',true,'Normal',NULL)->>'code'='unknown_business'$q$);
RESET ROLE;

-- ===== STAFF =====
SELECT set_config('request.jwt.claims', json_build_object('sub',staff_id,'role','authenticated')::text, true) FROM fx;
SET LOCAL ROLE authenticated;
SELECT pg_temp.t('staff: read own-business leads', 'ok:1', $q$SELECT 1 FROM leads WHERE id='aaaaaaaa-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('staff: update lead status (workflow)', 'ok:1', $q$UPDATE leads SET status='Qualified' WHERE id='aaaaaaaa-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('staff: move escalation New->In Review (workflow)', 'ok:1', $q$UPDATE escalations SET status='In Review' WHERE id='eeeeeeee-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('staff: mark notification read (workflow)', 'ok:1', $q$UPDATE notifications SET read_at=now() WHERE id='dddddddd-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('staff: append message (workflow)', 'ok:1', $q$INSERT INTO messages(business_id,conversation_id,sender,body) SELECT biz,'bbbbbbbb-0000-4000-8000-000000000002','ai','x' FROM fx$q$);
SELECT pg_temp.t('staff: cannot delete lead', 'ok:0', $q$DELETE FROM leads WHERE id='aaaaaaaa-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('staff: cannot delete notification', 'ok:0', $q$DELETE FROM notifications WHERE id='dddddddd-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('staff: cannot delete sim conversation', 'ok:0', $q$DELETE FROM conversations WHERE id='bbbbbbbb-0000-4000-8000-000000000002'$q$);
SELECT pg_temp.t('staff: cannot delete slot', 'ok:0', $q$DELETE FROM availability_slots WHERE id='cccccccc-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('staff: cannot create slot', 'err', $q$INSERT INTO availability_slots(business_id,starts_at,ends_at) SELECT biz,'2030-02-01T15:00Z','2030-02-01T16:00Z' FROM fx$q$);
SELECT pg_temp.t('staff: cannot edit slot', 'ok:0', $q$UPDATE availability_slots SET is_booked=true WHERE id='cccccccc-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('staff: cannot insert appointment directly', 'err', $q$INSERT INTO appointments(business_id,ref_code,customer_name,service_label,starts_at,ends_at) SELECT biz,'A-X','x','x',now(),now() FROM fx$q$);
SELECT pg_temp.t('staff: cannot edit services', 'ok:0', $q$UPDATE services SET base_price=1 WHERE business_id=(SELECT biz FROM fx)$q$);
SELECT pg_temp.t('staff: cannot see business B leads', 'ok:0', $q$SELECT 1 FROM leads WHERE id='aaaaaaaa-0000-4000-8000-000000000002'$q$);
SELECT pg_temp.t('staff: cannot move lead to business B', 'err', $q$UPDATE leads SET business_id=(SELECT other_biz FROM fx) WHERE id='aaaaaaaa-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('staff: cannot insert lead into business B', 'err', $q$INSERT INTO leads(business_id,ref_code,customer_name,service_requested) SELECT other_biz,'L-X','x','x' FROM fx$q$);
SELECT pg_temp.t('staff: cannot edit sim_state', 'err', $q$UPDATE conversations SET sim_state='{"version":99}' WHERE id='bbbbbbbb-0000-4000-8000-000000000002'$q$);
SELECT pg_temp.t('staff: cannot change processing claim', 'err', $q$UPDATE conversations SET sim_state=sim_state||'{"processing":null}' WHERE id='bbbbbbbb-0000-4000-8000-000000000002'$q$);
SELECT pg_temp.t('staff: cannot insert conversation with preset sim_state', 'err', $q$INSERT INTO conversations(business_id,ref_code,customer_name,channel,is_simulation,sim_state) SELECT biz,'C-X','x','AI simulator',true,'{"version":5}' FROM fx$q$);
SELECT pg_temp.t('staff: workflow update without sim_state still allowed', 'ok:1', $q$UPDATE conversations SET outcome='Qualified' WHERE id='bbbbbbbb-0000-4000-8000-000000000002'$q$);
SELECT pg_temp.t('staff: cannot turn practice lead into real', 'err', $q$UPDATE leads SET is_simulation=false WHERE id='aaaaaaaa-0000-4000-8000-000000000003'$q$);
SELECT pg_temp.t('staff: cannot turn real lead into practice', 'err', $q$UPDATE leads SET is_simulation=true WHERE id='aaaaaaaa-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('staff: cannot link practice conversation to real lead', 'err', $q$UPDATE conversations SET lead_id='aaaaaaaa-0000-4000-8000-000000000001' WHERE id='bbbbbbbb-0000-4000-8000-000000000002'$q$);
SELECT pg_temp.t('staff: practice conversation links to practice lead', 'ok:1', $q$UPDATE conversations SET lead_id='aaaaaaaa-0000-4000-8000-000000000003' WHERE id='bbbbbbbb-0000-4000-8000-000000000002'$q$);
SELECT pg_temp.t('staff: cannot create real conversation on practice lead', 'err', $q$INSERT INTO conversations(business_id,ref_code,customer_name,channel,is_simulation,lead_id) SELECT biz,'C-X2','x','Web chat',false,'aaaaaaaa-0000-4000-8000-000000000003' FROM fx$q$);
SELECT pg_temp.t('staff: cannot create real escalation on practice lead', 'err', $q$INSERT INTO escalations(business_id,ref_code,customer_name,reason,is_simulation,lead_id) SELECT biz,'E-X','x','x',false,'aaaaaaaa-0000-4000-8000-000000000003' FROM fx$q$);
SELECT pg_temp.t('staff: cannot mix follow-up practice lead with real conversation', 'err', $q$INSERT INTO follow_ups(business_id,lead_id,conversation_id,scheduled_for) SELECT biz,'aaaaaaaa-0000-4000-8000-000000000003','bbbbbbbb-0000-4000-8000-000000000001','2030-01-09T15:00Z' FROM fx$q$);
SELECT pg_temp.t('staff: real-list query hides practice leads', 'ok:0', $q$SELECT 1 FROM leads WHERE business_id=(SELECT biz FROM fx) AND is_simulation=false AND id='aaaaaaaa-0000-4000-8000-000000000003'$q$);
SELECT pg_temp.t('staff: cannot grant self owner (RLS: 0 rows)', 'ok:0', $q$UPDATE business_members SET role='owner' WHERE user_id=(SELECT staff_id FROM fx)$q$);
SELECT pg_temp.t('staff: cannot call web inquiry function', 'err', $q$SELECT submit_web_inquiry('demo-air-hvac',gen_random_uuid(),'x','phone','5125550100','x','78701','12 Test St','',true,'Normal',NULL)$q$);
SELECT pg_temp.t('staff: cannot insert web inquiry directly', 'err', $q$INSERT INTO web_inquiries(business_id,submission_id,contact_method,contact_value,service_address,in_service_area) SELECT biz,gen_random_uuid(),'phone','5125550100','12 Test St',true FROM fx$q$);
SELECT pg_temp.t('staff: reads own-business web inquiry', 'ok:1', $q$SELECT 1 FROM web_inquiries WHERE submission_id='99999999-0000-4000-8000-000000000001'$q$);
RESET ROLE;

-- ===== OWNER =====
SELECT set_config('request.jwt.claims', json_build_object('sub',owner_id,'role','authenticated')::text, true) FROM fx;
SET LOCAL ROLE authenticated;
SELECT pg_temp.t('owner: cannot delete real conversation (RLS: 0 rows)', 'ok:0', $q$DELETE FROM conversations WHERE id='bbbbbbbb-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('owner: cannot delete real escalation', 'err', $q$DELETE FROM escalations WHERE id='eeeeeeee-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('owner: cannot delete lead with real history', 'err', $q$DELETE FROM leads WHERE id='aaaaaaaa-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('owner: cannot edit message', 'ok:0', $q$UPDATE messages SET body='edited' WHERE conversation_id='bbbbbbbb-0000-4000-8000-000000000002'$q$);
SELECT pg_temp.t('owner: cannot edit sim_state version', 'err', $q$UPDATE conversations SET sim_state=jsonb_set(sim_state,'{version}','7') WHERE id='bbbbbbbb-0000-4000-8000-000000000002'$q$);
SELECT pg_temp.t('owner: cannot edit real conversation sim_state', 'err', $q$UPDATE conversations SET sim_state='{"processing":{"at":"2030-01-01"}}' WHERE id='bbbbbbbb-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('owner: cannot flip conversation to real', 'err', $q$UPDATE conversations SET is_simulation=false WHERE id='bbbbbbbb-0000-4000-8000-000000000002'$q$);
SELECT pg_temp.t('owner: cannot move escalation to business B', 'err', $q$UPDATE escalations SET business_id=(SELECT other_biz FROM fx) WHERE id='eeeeeeee-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('owner: cannot delete business B lead', 'ok:0', $q$DELETE FROM leads WHERE id='aaaaaaaa-0000-4000-8000-000000000002'$q$);
SELECT pg_temp.t('owner: create slot', 'ok:1', $q$INSERT INTO availability_slots(business_id,starts_at,ends_at) SELECT biz,'2030-02-01T15:00Z','2030-02-01T16:00Z' FROM fx$q$);
SELECT pg_temp.t('owner: delete notification', 'ok:1', $q$DELETE FROM notifications WHERE id='dddddddd-0000-4000-8000-000000000001'$q$);
-- Book first (own statement), then check: a booking call nested in a WHERE over appointments is never evaluated when the table is empty.
SELECT pg_temp.t('owner: practice lead books practice slot', 'ok:1', $q$SELECT 1 WHERE (book_slot((SELECT biz FROM fx),'aaaaaaaa-0000-4000-8000-000000000003','cccccccc-0000-4000-8000-000000000001','AC tune-up','12 Test St (fictional)')->>'ok')::boolean$q$);
SELECT pg_temp.t('owner: practice booking is marked practice', 'ok:1', $q$SELECT 1 FROM appointments a WHERE a.lead_id='aaaaaaaa-0000-4000-8000-000000000003' AND a.slot_id='cccccccc-0000-4000-8000-000000000001' AND a.is_simulation$q$);
SELECT pg_temp.t('owner: cannot turn practice appointment real', 'err', $q$UPDATE appointments SET is_simulation=false WHERE lead_id='aaaaaaaa-0000-4000-8000-000000000003'$q$);
SELECT pg_temp.t('owner: cannot move practice appointment to real lead', 'err', $q$UPDATE appointments SET lead_id='aaaaaaaa-0000-4000-8000-000000000001' WHERE lead_id='aaaaaaaa-0000-4000-8000-000000000003'$q$);
SELECT pg_temp.t('owner: real-list query hides practice appointments', 'ok:0', $q$SELECT 1 FROM appointments WHERE business_id=(SELECT biz FROM fx) AND is_simulation=false AND lead_id='aaaaaaaa-0000-4000-8000-000000000003'$q$);
SELECT pg_temp.t('owner: delete practice appointment', 'ok:1', $q$DELETE FROM appointments WHERE lead_id='aaaaaaaa-0000-4000-8000-000000000003'$q$);
SELECT pg_temp.t('owner: delete practice lead', 'ok:1', $q$DELETE FROM leads WHERE id='aaaaaaaa-0000-4000-8000-000000000003'$q$);
SELECT pg_temp.t('owner: follow-up kept (not cascade-deleted) after lead delete', 'ok:1', $q$SELECT 1 FROM follow_ups WHERE id='ffffffff-0000-4000-8000-000000000001' AND lead_id IS NULL$q$);
SELECT pg_temp.t('owner: simulator cleanup deletes sim conversation+messages', 'ok:1', $q$DELETE FROM conversations WHERE id='bbbbbbbb-0000-4000-8000-000000000002'$q$);
SELECT pg_temp.t('owner: delete slot', 'ok:1', $q$DELETE FROM availability_slots WHERE id='cccccccc-0000-4000-8000-000000000001'$q$);
RESET ROLE;

-- ===== TRUSTED SERVER (service role) =====
SET LOCAL ROLE service_role;
SELECT pg_temp.t('service: trusted sim_state write allowed', 'ok:1', $q$UPDATE conversations SET sim_state='{"version":2}' WHERE id='bbbbbbbb-0000-4000-8000-000000000001'$q$);
RESET ROLE;

-- ===== OTHER BUSINESS OWNER =====
SELECT set_config('request.jwt.claims', json_build_object('sub',other_owner,'role','authenticated')::text, true) FROM fx;
SET LOCAL ROLE authenticated;
SELECT pg_temp.t('business B owner: cannot read demo web inquiry', 'ok:0', $q$SELECT 1 FROM web_inquiries WHERE submission_id='99999999-0000-4000-8000-000000000001'$q$);
SELECT pg_temp.t('business B owner: cannot read web-inquiry lead', 'ok:0', $q$SELECT 1 FROM leads WHERE ref_code LIKE 'L-WEB-%'$q$);
RESET ROLE;

-- ===== SIGNED OUT =====
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SET LOCAL ROLE anon;
SELECT pg_temp.t('anon: cannot read leads (RLS: 0 rows)', 'ok:0', $q$SELECT 1 FROM leads$q$);
SELECT pg_temp.t('anon: cannot call web inquiry function', 'err', $q$SELECT submit_web_inquiry('demo-air-hvac',gen_random_uuid(),'x','phone','5125550100','x','78701','12 Test St','',true,'Normal',NULL)$q$);
SELECT pg_temp.t('anon: cannot read web inquiries', 'err', $q$SELECT 1 FROM web_inquiries$q$);
SELECT pg_temp.t('anon: cannot edit submitted lead (RLS: 0 rows)', 'ok:0', $q$UPDATE leads SET status='Closed' WHERE ref_code LIKE 'L-WEB-%'$q$);
SELECT pg_temp.t('anon: cannot delete web inquiries', 'err', $q$DELETE FROM web_inquiries$q$);
SELECT pg_temp.t('anon: cannot delete leads (RLS: 0 rows)', 'ok:0', $q$DELETE FROM leads$q$);
RESET ROLE;

SELECT CASE WHEN expected=actual THEN 'PASS' ELSE 'FAIL' END AS res, name, expected, actual FROM r;
SELECT count(*) FILTER (WHERE expected=actual) AS passed, count(*) AS total FROM r;
ROLLBACK;
