-- Restrict direct API-role access to the admin allowlist and inquiry records.
-- The application accesses these tables only through trusted Edge Functions.

REVOKE ALL PRIVILEGES ON TABLE public.admin_users
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.admin_users TO service_role;

REVOKE ALL PRIVILEGES ON TABLE public.custom_cake_inquiries
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.custom_cake_inquiries TO service_role;
