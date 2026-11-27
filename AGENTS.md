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

- The GitHub clone contains the approved frontend and Cloudflare static export configuration.
- Supabase JS dependency and a browser client utility are now present.
- `.env.example` documents browser-safe public configuration; never display or commit `.env.local` values.
- Supabase Edge Function configuration, shared helpers, and two public GET-only functions are prepared locally.
- The base `site_content` migration has been applied by the owner. The Phase 2 product/content seed migration remains unapplied.
- The storefront now calls the public catalog and public site-content Edge Functions; confirm those functions are deployed and public build environment variables are configured before expecting live data.
- Checkout and homepage order forms are frontend previews only.
- The custom cake inquiry form is frontend-only.
- No admin login or dashboard exists.
- The approved storefront layout remains intact; product/menu and selected public copy are sourced from Supabase with local copy used while content loads or if it is unavailable.
- Dependency installation reported two vulnerabilities; do not attempt automatic fixes without authorization.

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

Phase 2 storefront integration is implemented locally. Review `docs/PHASE2_CHECKPOINT.md`; do not apply its seed migration or deploy functions without the owner's approval.
