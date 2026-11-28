# Phase 3A checkpoint — customer order system

**Status:** both Phase 3A database migrations have been manually applied to Supabase and verified. The `create-order` Edge Function is deployed to production. The Deno type-check passed. The latest local checkout and Turnstile frontend code has not yet been included in a Cloudflare Pages production build; live checkout testing remains pending.

## Existing schema and security inspected

- `products` has `id`, unique `slug`, `name`, `unit_label`, `price`, and `is_available` fields used by order creation.
- `orders` already has a unique generated `order_number`, separate `order_status` and `payment_status` fields, and a unique nullable `customer_submission_key` for idempotency.
- `order_items` stores product identity, name and unit snapshots, quantity, unit price, and line total.
- Existing RLS policies remain unchanged: public product reads are limited to available products; customer orders and order items have admin read/update policies only.
- Read-only privilege inspection confirmed `service_role` can read products and insert/select orders and order items.

## Implementation

- The checkout and homepage order form submit customer details and product slug/quantity only. The browser does not submit prices, totals, or status values as authoritative data.
- `create-order` validates JSON size, customer fields, fulfilment, date, payment preference, item counts, quantities, and product slugs.
- `create_customer_order` uses a pinned `search_path`, `SECURITY DEFINER`, and a `service_role`-only EXECUTE grant. It locks and reads available product rows, snapshots names/prices/units, calculates totals, sets status to `new` and payment to `pending`, and writes order/items in one transaction.
- The RPC serializes requests by the existing unique submission key and compares customer fields plus item slug/quantity snapshots. Identical retries return the existing order; changed payloads return a safe conflict without returning the existing order details.
- The migration adds `order_items.product_slug` so retries remain comparable after a product is renamed, marked unavailable, or deleted (`product_id` uses `ON DELETE SET NULL`).
- The browser persists only the random submission UUID for retry protection; it does not store a customer-data-derived fingerprint. A mismatch requires an explicit confirmation before starting a separate order.
- Delivery fee remains zero because no trusted delivery-fee configuration exists in the inspected schema. Any delivery fee is to be confirmed manually.
- The existing storefront styling and cart persistence remain; error, empty-cart, and in-progress states use the current layout.

## Live state and remaining release steps

1. The migrations `20261128020000_create_customer_order_rpc.sql` and `20261128030000_add_order_abuse_protection.sql` have been applied manually and verified. Do not rerun them against the live database.
2. `create-order` is deployed to production. The required Supabase Edge Function secrets are configured; secret values must remain out of documentation, frontend code, and Git.
3. The Cloudflare Pages Production variable `NEXT_PUBLIC_TURNSTILE_SITE_KEY` has been added and saved. Trigger a new production build only after the reviewed frontend release is pushed to the connected GitHub production branch.
4. After that build, test successful, invalid, duplicate, and unavailable-product submissions against production, then verify saved orders and items without trusting browser totals.

## Checks

- `npm run build` passed and generated a static export.
- `git diff --check` passed (Git emitted existing line-ending normalization warnings).
- `deno check --no-lock supabase/functions/create-order/index.ts` passed.
- The Cloudflare Pages production build with the latest local checkout and Turnstile code has not yet run. Live checkout testing is pending that build.
