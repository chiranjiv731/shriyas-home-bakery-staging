# Phase 3A — guest checkout abuse protection

**Status:** the rate-limit migration has been manually applied and verified. `create-order` is deployed to production, and its required Supabase secrets are configured. The Cloudflare Pages Production Turnstile site key is saved. A production website build containing the latest local checkout/Turnstile code and live checkout testing are still pending.

## Protection flow

1. The storefront renders Cloudflare Turnstile using the public `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.
2. The browser sends the one-use Turnstile token with the existing order payload. It is held in memory only.
3. `create-order` validates the request, verifies the token with Cloudflare Siteverify, and checks the returned hostname and action against server configuration.
4. The function normalizes the phone number and computes an HMAC-SHA-256 fingerprint with `ORDER_RATE_LIMIT_HMAC_SECRET`; the raw phone and fingerprint are never logged.
5. The function calls the service-role-only `consume_order_rate_limit` RPC. It permits up to 5 new submission keys per phone fingerprint in 15 minutes and 120 new submissions globally per hour. Same-key retries for the same fingerprint do not consume another attempt. Different fingerprint reuse is rejected.
6. Only after both protection checks succeed does the existing atomic order RPC run.

No request IP header is trusted or used. The database ledger stores only a keyed phone digest, submission UUID, and timestamp. Expired entries older than seven days are pruned during limiter calls. The ledger table has RLS enabled and no direct grants to API roles; only the `SECURITY DEFINER` function can access it, and only `service_role` can execute that function.

## Configuration status and release steps

- The Cloudflare Pages Production environment variable `NEXT_PUBLIC_TURNSTILE_SITE_KEY` has been added and saved. This public site key is intended for the browser; it is not a secret.
- The required Supabase Edge Function secrets are configured: `TURNSTILE_SECRET_KEY`, `TURNSTILE_ALLOWED_HOSTNAMES`, and `ORDER_RATE_LIMIT_HMAC_SECRET`. Never place secret values in `.env.local`, `NEXT_PUBLIC_*`, source, logs, or Git.
- The two Phase 3A migrations have already been manually applied and verified. Do not run them again against production.
- `create-order` has already been deployed to production. No additional function deployment is required for this release checkpoint.
- The latest local checkout/Turnstile frontend code still needs to be pushed through the reviewed GitHub release so Cloudflare Pages can rebuild with the saved Production site key. Live checkout testing remains pending that build.
- For local browser testing, use a Cloudflare Turnstile test site key/secret and explicitly allow `localhost`; never reuse production secrets in local development.

## Failure and retry behavior

- Missing secrets, Siteverify network/API errors, hostname/action mismatch, and limiter RPC errors fail closed. No order RPC is called in those cases.
- Turnstile tokens are single-use; the widget resets after each submission attempt so a retry obtains a fresh token.
- The existing random submission key is unchanged. A failed request can retry with the same key; limiter retries do not consume more attempts, and the order RPC continues to enforce same-payload idempotency and different-payload conflicts.
- A rate-limit denial returns HTTP 429 with a generic retry-later message. A temporary verification/limiter infrastructure failure returns HTTP 503.

## Limitations and review notes

- Turnstile reduces automated submissions but is not proof of a real customer; human farms and targeted abuse remain possible.
- The phone fingerprint limit can be bypassed by changing phone numbers. The global cap bounds order attempts even then. There is deliberately no client-IP limit because this Edge Function has no verified trusted client-IP source in this architecture; forwarding headers can be spoofed.
- The global 120/hour ceiling can temporarily pause legitimate guest checkout during a sharp traffic spike. Review operational volume before production and monitor safe aggregate limiter outcomes without logging customer data.
- The global advisory lock favors correctness and simplicity at this low expected bakery order volume; high traffic would justify a dedicated atomic limiter design.
- The production migration and Edge Function setup are complete. Integration testing of the public checkout remains pending the Cloudflare Pages production build.
