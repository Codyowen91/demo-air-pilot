REVOKE ALL ON public.web_inquiries FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.web_inquiries FROM authenticated;