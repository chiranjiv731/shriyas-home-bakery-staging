# Phase 2 checkpoint — storefront data integration

**Status:** storefront client integration is implemented locally. No migration was run and no Edge Function was deployed in this phase.

## Changes

- Product rows are fetched through the public catalog Edge Function and mapped to the existing cart/menu product shape using stable slugs.
- Available products follow the database `sort_order`; the existing category filters, search, price sort, product cards, and cart remain in place.
- Public website copy, contact details, homepage imagery, and section text are fetched through the public site-content function. Existing copy in `lib/config.ts` remains the local fallback.
- Loading, retryable error, empty-menu, and image fallback states were added with the current storefront palette.
- `20261128010000_seed_storefront_content.sql` seeds the eight existing products and current public copy. It uses unique slug/key conflicts with `DO NOTHING`, preserving later edits and avoiding duplicate inserts.

## Required before live data appears

1. Review and apply the seed migration after the already-applied `site_content` table migration.
2. Deploy `public-catalog` and `public-site-content` Edge Functions.
3. Configure `NEXT_PUBLIC_SUPABASE_URL` and a publishable/anon key in the local environment and Cloudflare Pages build environment.
4. Rebuild and publish the static site through the separately approved deployment process.

Checkout, order submission, payment, custom cake inquiry submission, and admin tools remain previews or unimplemented.
