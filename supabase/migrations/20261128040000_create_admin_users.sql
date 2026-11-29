-- Reconstructed current-schema migration from verified Staging metadata.
-- This is not the original historical table-creation migration.

CREATE TABLE public.admin_users (
  user_id uuid NOT NULL PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_users OWNER TO postgres;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Access is limited to the service-side admin authorization helper.
REVOKE ALL PRIVILEGES ON TABLE public.admin_users FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.admin_users TO service_role;
