-- Staging Products foundation. This must precede the Orders foundation because
-- order_items.product_id references public.products(id).
CREATE TABLE public.products (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  description text NOT NULL DEFAULT '',
  price numeric NOT NULL,
  unit_label text NOT NULL,
  image_url text NOT NULL,
  image_alt text,
  badge text,
  sort_order integer NOT NULL DEFAULT 0,
  is_available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT products_pkey PRIMARY KEY (id),
  CONSTRAINT products_slug_key UNIQUE (slug),
  CONSTRAINT products_price_nonnegative CHECK (price >= 0),
  CONSTRAINT products_category_allowed CHECK (category IN ('Bakes', 'Desserts', 'Cookies', 'Sweets'))
);

CREATE INDEX idx_products_available ON public.products (is_available);
CREATE INDEX idx_products_category ON public.products (category);
CREATE INDEX idx_products_sort_order ON public.products (sort_order);

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

-- Remove any default grants, then expose read-only access to browser roles.
REVOKE ALL PRIVILEGES ON TABLE public.products FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.products TO anon, authenticated;

-- The public catalog is served through the anon/publishable client and filters
-- available products. RLS independently enforces that filter for both roles.
CREATE POLICY "Public can view available products"
  ON public.products
  FOR SELECT
  TO anon, authenticated
  USING (is_available = true);

-- No browser write policy is created. Staging currently has no product-admin
-- Edge Function; any future product management must use authorizeAdmin and
-- server-side service-role access after authorization.
