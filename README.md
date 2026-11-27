# Shriya's Home Bakery

A responsive Next.js storefront frontend with a sample bakery catalog and local preview interactions. The checkout is deliberately a demo: it does not send orders or collect payments.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Project structure

- `app/page.tsx` — storefront, home menu, signature cheesecake feature, product detail, cart, checkout and custom cake inquiry UI
- `app/globals.css` — responsive editorial bakery design system
- `lib/products.ts` — storefront product types and menu filter categories
- `lib/config.ts` — centralized bakery contact and social placeholders

Product photos use Unsplash image URLs. Replace the sample contact details, social profile, address and opening hours in `lib/config.ts` before launch.

## Supabase storefront integration

The storefront reads available products and published website content through the public GET-only Supabase Edge Functions. Copy `.env.example` to `.env.local` and fill in the project URL and publishable/anon key. For Cloudflare Pages, configure those same public values as build environment variables. Never put a service-role or secret key in a `NEXT_PUBLIC_*` variable.

The base `site_content` migration has been applied. The Phase 2 seed migration is still unapplied; it idempotently seeds the existing catalog and public website copy. The Edge Functions must also be deployed before the live storefront reads work. Checkout and inquiry interactions remain local previews. See `docs/PHASE2_CHECKPOINT.md` for status and manual steps.
