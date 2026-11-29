-- Reconstructed current-schema migration from verified Staging metadata.
-- This is not the original historical table-creation migration.

CREATE TABLE public.custom_cake_inquiries (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  reference_number text NOT NULL DEFAULT (
    'CAKE-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
  ) UNIQUE,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  occasion text NOT NULL,
  flavour text,
  size_label text,
  preferred_date date NOT NULL,
  cake_message text,
  instructions text,
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'contacted', 'quoted', 'accepted', 'declined', 'converted')),
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.custom_cake_inquiries OWNER TO postgres;
ALTER TABLE public.custom_cake_inquiries ENABLE ROW LEVEL SECURITY;

-- Trusted Edge Functions use the service role; browser roles receive no access.
REVOKE ALL PRIVILEGES ON TABLE public.custom_cake_inquiries FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.custom_cake_inquiries TO service_role;
