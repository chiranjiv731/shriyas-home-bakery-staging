# Shriya's Home Bakery

## Project context

This repository contains the approved storefront for Shriya's Home Bakery. The project is being continued across computers and Codex chats; use this file as the persistent project context.

## Architecture

- Next.js 15
- TypeScript
- React 19
- Static export configured for Cloudflare Pages
- Supabase is the intended database and backend

## Frontend rules

- The existing storefront design is approved.
- Never redesign, restyle, rewrite, or change existing frontend components unless explicitly asked.
- Preserve the current UI, responsive layout, content, colors, typography, animations, and user experience.
- Prefer minimal, isolated functional changes.

## Project goal

Build a real commercial bakery ordering website with:

1. Product and menu catalog
2. Real customer order submission and persistent storage
3. Custom cake inquiry submission and persistent storage
4. Secure admin authentication
5. An admin dashboard accessible through the website
6. Order management, tracking order status and payment status separately
7. Customer and order details visible only to authorized admins
8. Secure Supabase integration
9. Deployment through Cloudflare

## Existing Supabase schema

Tables:

- `products`
- `orders`
- `order_items`
- `custom_cake_inquiries`
- `admin_users`

Known relationships:

- `order_items.order_id` → `orders.id`
- `order_items.product_id` → `products.id`

Do not assume other schema details. Inspect and verify them before relying on them.

## Current repository state

- The approved storefront is connected to the public catalog and public site-content Edge Functions. The owner confirmed the seed migration was applied, the public functions deployed, and the endpoints returned 8 products and 9 content entries.
- The base `site_content` migration and Phase 2 seed migration are applied in the intended Supabase project.
- `.env.example` documents browser-safe public configuration; never display or commit `.env.local` values.
- Phase 3A order creation migrations have been manually applied to Supabase and verified. The `create-order` Edge Function is deployed to production, with required Edge Function secrets configured.
- The latest local checkout and Turnstile frontend code has not yet been included in a Cloudflare Pages production build. Live checkout testing remains pending that build.
- The order form and checkout preserve the approved layout. Payment remains pending for manual confirmation; no payment gateway is integrated.
- Custom cake inquiry submission is still frontend-only. No admin login or dashboard exists.
- Dependency installation previously reported two vulnerabilities; do not attempt automatic fixes without authorization.

Recheck the repository before implementation because this state can change.

## Development safety

- Never expose environment secrets, API keys, customer data, or passwords in output, logs, commits, or client-visible code.
- Never place Supabase service-role or secret keys in frontend code or `NEXT_PUBLIC_*` variables. Only use publishable/anon keys in browser code, with appropriate Row Level Security.
- Never make production database changes, migrations, deletions, destructive SQL, or security-policy changes without explicit approval.
- Do not deploy without explicit approval.
- Never run `npm audit fix --force`.
- Inspect and explain database security changes before making them; obtain explicit approval for production policy changes.
- Test anonymous, authenticated non-admin, and admin access separately when implementing or changing authorization.
- Do not assume static export alone can safely handle trusted server-side order processing. Evaluate Cloudflare Pages Functions or Supabase Edge Functions as appropriate.
- Maintain a clear changelog or checkpoint after each implementation phase.

## Current phase

Phase 3A backend migrations and the `create-order` Edge Function are live. See `docs/PHASE3A_CHECKPOINT.md`; the latest storefront checkout/Turnstile frontend release and production checkout testing are still pending.
