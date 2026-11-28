-- Private attempt ledger for guest-order rate limiting. Apply after the Phase 3A order migration.
CREATE TABLE public.order_rate_limit_events (
  submission_key uuid PRIMARY KEY,
  phone_digest text NOT NULL CHECK (phone_digest ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX order_rate_limit_events_phone_created_idx
  ON public.order_rate_limit_events (phone_digest, created_at);
CREATE INDEX order_rate_limit_events_created_idx
  ON public.order_rate_limit_events (created_at);

ALTER TABLE public.order_rate_limit_events ENABLE ROW LEVEL SECURITY;

-- No API role, including service_role, receives direct access to the ledger.
-- The SECURITY DEFINER limiter below is the only access path.
REVOKE ALL ON TABLE public.order_rate_limit_events FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.consume_order_rate_limit(
  p_submission_key uuid,
  p_phone_digest text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_existing_digest text;
  v_phone_attempts integer;
  v_global_attempts integer;
BEGIN
  IF p_submission_key IS NULL OR p_phone_digest IS NULL OR p_phone_digest !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_rate_limit_request';
  END IF;

  -- Serialize checks and inserts so concurrent requests cannot exceed either limit.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('guest-order-rate-limit-v1', 0));

  -- Idempotent transport retries do not consume another attempt. Rebinding a key
  -- to a different phone fingerprint is rejected and left for the order RPC to
  -- report as a conflict if an order already exists.
  SELECT phone_digest INTO v_existing_digest
  FROM public.order_rate_limit_events
  WHERE submission_key = p_submission_key;
  IF FOUND THEN
    IF v_existing_digest = p_phone_digest THEN
      RETURN 'retry';
    END IF;
    RETURN 'key_conflict';
  END IF;

  DELETE FROM public.order_rate_limit_events
  WHERE created_at < pg_catalog.now() - interval '7 days';

  SELECT pg_catalog.count(*) INTO v_phone_attempts
  FROM public.order_rate_limit_events
  WHERE phone_digest = p_phone_digest
    AND created_at >= pg_catalog.now() - interval '15 minutes';
  IF v_phone_attempts >= 5 THEN
    RETURN 'rate_limited';
  END IF;

  SELECT pg_catalog.count(*) INTO v_global_attempts
  FROM public.order_rate_limit_events
  WHERE created_at >= pg_catalog.now() - interval '1 hour';
  IF v_global_attempts >= 120 THEN
    RETURN 'rate_limited';
  END IF;

  INSERT INTO public.order_rate_limit_events (submission_key, phone_digest)
  VALUES (p_submission_key, p_phone_digest);
  RETURN 'allowed';
END;
$function$;

-- The limiter is callable only by the trusted create-order Edge Function.
REVOKE ALL ON FUNCTION public.consume_order_rate_limit(uuid, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.consume_order_rate_limit(uuid, text) TO service_role;
