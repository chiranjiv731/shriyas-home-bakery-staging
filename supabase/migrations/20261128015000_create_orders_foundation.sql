-- Staging Orders foundation, based on the verified Production schema metadata.
-- This migration intentionally precedes create_customer_order, which assumes
-- both order tables exist.
CREATE TABLE public.orders (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_number text NOT NULL DEFAULT ('SHB-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  customer_email text,
  fulfilment text NOT NULL,
  delivery_address text,
  needed_by date NOT NULL,
  customer_notes text,
  payment_method text,
  payment_status text NOT NULL DEFAULT 'pending',
  order_status text NOT NULL DEFAULT 'new',
  currency text NOT NULL DEFAULT 'INR',
  subtotal numeric NOT NULL DEFAULT 0,
  delivery_fee numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  customer_submission_key uuid,
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_pkey PRIMARY KEY (id),
  CONSTRAINT orders_order_number_key UNIQUE (order_number),
  CONSTRAINT orders_customer_submission_key_key UNIQUE (customer_submission_key),
  CONSTRAINT orders_subtotal_nonnegative CHECK (subtotal >= 0),
  CONSTRAINT orders_delivery_fee_nonnegative CHECK (delivery_fee >= 0),
  CONSTRAINT orders_total_nonnegative CHECK (total >= 0),
  CONSTRAINT orders_fulfilment_allowed CHECK (fulfilment IN ('home_delivery', 'self_pickup')),
  CONSTRAINT orders_order_status_allowed CHECK (order_status IN ('new', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'completed', 'cancelled')),
  CONSTRAINT orders_payment_status_allowed CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
  CONSTRAINT orders_home_delivery_address_required CHECK (
    fulfilment <> 'home_delivery' OR (delivery_address IS NOT NULL AND btrim(delivery_address) <> '')
  )
);

CREATE TABLE public.order_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  product_id uuid,
  product_name text NOT NULL,
  unit_label text NOT NULL,
  option_label text,
  quantity integer NOT NULL,
  unit_price numeric NOT NULL,
  line_total numeric NOT NULL,
  product_slug text,
  CONSTRAINT order_items_pkey PRIMARY KEY (id),
  CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id)
    REFERENCES public.orders (id) ON DELETE CASCADE,
  CONSTRAINT order_items_product_id_fkey FOREIGN KEY (product_id)
    REFERENCES public.products (id) ON DELETE SET NULL,
  CONSTRAINT order_items_quantity_positive CHECK (quantity > 0),
  CONSTRAINT order_items_unit_price_nonnegative CHECK (unit_price >= 0),
  CONSTRAINT order_items_line_total_nonnegative CHECK (line_total >= 0)
);

-- The list endpoint sorts by created_at and filters by each status.
CREATE INDEX orders_created_at_desc_idx ON public.orders (created_at DESC);
CREATE INDEX orders_order_status_created_at_idx ON public.orders (order_status, created_at DESC);
CREATE INDEX orders_payment_status_created_at_idx ON public.orders (payment_status, created_at DESC);

-- Detail lookup and idempotency compare items by order_id; product_id supports
-- the ON DELETE SET NULL foreign-key action without scanning all order items.
CREATE INDEX order_items_order_id_idx ON public.order_items (order_id);
CREATE INDEX order_items_product_id_idx ON public.order_items (product_id);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- Browser roles receive no direct access to customer/order data. Trusted Edge
-- Functions use service_role only after their own request-specific validation
-- and (for admin endpoints) authorizeAdmin checks.
REVOKE ALL ON TABLE public.orders FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.order_items FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.orders TO service_role;
GRANT SELECT, INSERT ON TABLE public.order_items TO service_role;
