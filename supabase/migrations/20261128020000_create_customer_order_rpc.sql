-- Creates orders atomically from trusted product rows. Apply only after review.
-- This function is called only by the create-order Edge Function using service_role.
-- Preserve the requested catalog key in each order item so retries can be compared
-- even if the product is later renamed, marked unavailable, or deleted (SET NULL FK).
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS product_slug text;

CREATE OR REPLACE FUNCTION public.create_customer_order(
  p_customer_submission_key uuid,
  p_customer_name text,
  p_customer_phone text,
  p_fulfilment text,
  p_delivery_address text,
  p_needed_by date,
  p_customer_notes text,
  p_payment_method text,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_order_id uuid;
  v_order_number text;
  v_item jsonb;
  v_slug text;
  v_quantity_text text;
  v_quantity integer;
  v_seen_slugs text[] := ARRAY[]::text[];
  v_existing_order public.orders%ROWTYPE;
  v_existing_item_count integer;
  v_product_id uuid;
  v_product_name text;
  v_unit_label text;
  v_unit_price numeric;
  v_subtotal numeric := 0;
  v_delivery_fee numeric := 0;
BEGIN
  IF p_customer_submission_key IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_submission_key';
  END IF;
  IF p_customer_name IS NULL OR pg_catalog.btrim(p_customer_name) = '' OR pg_catalog.char_length(pg_catalog.btrim(p_customer_name)) > 100 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_customer_name';
  END IF;
  IF p_customer_phone IS NULL OR p_customer_phone !~ '^[+0-9][0-9 ()-]{7,23}$' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_customer_phone';
  END IF;
  IF p_fulfilment NOT IN ('home_delivery', 'self_pickup') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_fulfilment';
  END IF;
  IF p_fulfilment = 'home_delivery' AND (p_delivery_address IS NULL OR pg_catalog.btrim(p_delivery_address) = '' OR pg_catalog.char_length(pg_catalog.btrim(p_delivery_address)) > 500) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_delivery_address';
  END IF;
  IF p_fulfilment = 'self_pickup' AND p_delivery_address IS NOT NULL AND pg_catalog.char_length(pg_catalog.btrim(p_delivery_address)) > 500 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_delivery_address';
  END IF;
  IF p_needed_by IS NULL OR p_needed_by < (pg_catalog.now() AT TIME ZONE 'Asia/Kolkata')::date THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_needed_by_date';
  END IF;
  IF p_customer_notes IS NOT NULL AND pg_catalog.char_length(p_customer_notes) > 1000 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_customer_notes';
  END IF;
  IF p_payment_method NOT IN ('upi', 'pickup') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_payment_method';
  END IF;
  IF p_items IS NULL OR pg_catalog.jsonb_typeof(p_items) <> 'array' OR pg_catalog.jsonb_array_length(p_items) < 1 OR pg_catalog.jsonb_array_length(p_items) > 25 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_items';
  END IF;

  -- Validate and normalize the item keys before looking up an existing request.
  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_items)
  LOOP
    IF pg_catalog.jsonb_typeof(v_item) <> 'object' THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_item';
    END IF;
    v_slug := v_item->>'slug';
    v_quantity_text := v_item->>'quantity';
    IF v_slug IS NULL OR v_slug !~ '^[a-z0-9-]{1,100}$' OR v_quantity_text !~ '^[1-9][0-9]?$' THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_item';
    END IF;
    v_quantity := v_quantity_text::integer;
    IF v_slug = ANY(v_seen_slugs) THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_item';
    END IF;
    v_seen_slugs := pg_catalog.array_append(v_seen_slugs, v_slug);
  END LOOP;

  -- Serialize calls using the same key before checking/inserting the order.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_customer_submission_key::text, 0));

  -- Same key + same saved payload returns the original order. A changed payload
  -- is a conflict and must never be mistaken for a successful retry.
  SELECT * INTO v_existing_order
  FROM public.orders
  WHERE customer_submission_key = p_customer_submission_key;
  IF FOUND THEN
    IF v_existing_order.customer_name IS DISTINCT FROM pg_catalog.btrim(p_customer_name)
      OR v_existing_order.customer_phone IS DISTINCT FROM pg_catalog.btrim(p_customer_phone)
      OR v_existing_order.fulfilment IS DISTINCT FROM p_fulfilment
      OR v_existing_order.delivery_address IS DISTINCT FROM (
        CASE WHEN p_fulfilment = 'home_delivery' THEN pg_catalog.btrim(p_delivery_address) ELSE NULL END
      )
      OR v_existing_order.needed_by IS DISTINCT FROM p_needed_by
      OR v_existing_order.customer_notes IS DISTINCT FROM NULLIF(pg_catalog.btrim(p_customer_notes), '')
      OR v_existing_order.payment_method IS DISTINCT FROM p_payment_method THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'idempotency_conflict';
    END IF;

    SELECT count(*) INTO v_existing_item_count
    FROM public.order_items WHERE order_id = v_existing_order.id;
    IF v_existing_item_count <> pg_catalog.jsonb_array_length(p_items) THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'idempotency_conflict';
    END IF;

    FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_items)
    LOOP
      v_slug := v_item->>'slug';
      v_quantity := (v_item->>'quantity')::integer;
      IF NOT EXISTS (
        SELECT 1 FROM public.order_items oi
        WHERE oi.order_id = v_existing_order.id
          AND oi.product_slug = v_slug
          AND oi.quantity = v_quantity
      ) THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'idempotency_conflict';
      END IF;
    END LOOP;

    RETURN pg_catalog.jsonb_build_object(
      'order_id', v_existing_order.id,
      'order_number', v_existing_order.order_number,
      'subtotal', v_existing_order.subtotal,
      'delivery_fee', v_existing_order.delivery_fee,
      'total', v_existing_order.total,
      'duplicate', true
    );
  END IF;

  INSERT INTO public.orders (
    customer_submission_key, customer_name, customer_phone, fulfilment,
    delivery_address, needed_by, customer_notes, payment_method,
    payment_status, order_status, currency, subtotal, delivery_fee, total
  ) VALUES (
    p_customer_submission_key, pg_catalog.btrim(p_customer_name), pg_catalog.btrim(p_customer_phone), p_fulfilment,
    CASE WHEN p_fulfilment = 'home_delivery' THEN pg_catalog.btrim(p_delivery_address) ELSE NULL END,
    p_needed_by, NULLIF(pg_catalog.btrim(p_customer_notes), ''), p_payment_method,
    'pending', 'new', 'INR', 0, 0, 0
  )
  RETURNING id, order_number INTO v_order_id, v_order_number;

  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_items)
  LOOP
    v_slug := v_item->>'slug';
    v_quantity := (v_item->>'quantity')::integer;

    SELECT id, name, unit_label, price
    INTO v_product_id, v_product_name, v_unit_label, v_unit_price
    FROM public.products
    WHERE slug = v_slug AND is_available = true
    FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'product_unavailable';
    END IF;

    INSERT INTO public.order_items (
      order_id, product_id, product_slug, product_name, unit_label, quantity, unit_price, line_total
    ) VALUES (
      v_order_id, v_product_id, v_slug, v_product_name, v_unit_label, v_quantity, v_unit_price, v_unit_price * v_quantity
    );
    v_subtotal := v_subtotal + (v_unit_price * v_quantity);
  END LOOP;

  UPDATE public.orders
  SET subtotal = v_subtotal, delivery_fee = v_delivery_fee, total = v_subtotal
  WHERE id = v_order_id;

  RETURN pg_catalog.jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'delivery_fee', v_delivery_fee,
    'total', v_subtotal,
    'duplicate', false
  );
END;
$function$;

-- PostgreSQL grants EXECUTE on new functions to PUBLIC by default. Remove that default
-- access and allow only the trusted Edge Function role to call this order writer.
REVOKE ALL ON FUNCTION public.create_customer_order(uuid, text, text, text, text, date, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_customer_order(uuid, text, text, text, text, date, text, text, jsonb) TO service_role;
