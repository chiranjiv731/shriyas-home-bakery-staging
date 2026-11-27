# Phase 1 checkpoint — Supabase backend foundation

**Status:** local implementation prepared; no database migration or function has been deployed.

## Included

- Browser client accepts only the Supabase URL and publishable/anon key from `NEXT_PUBLIC_*` variables.
- Two public read-only Edge Functions provide available products and published website content.
- Shared Edge Function helpers cover CORS/OPTIONS, JSON response handling, bounded JSON input parsing, and common field validation for later write endpoints.
- The `site_content` migration is an unapplied proposal. It enables RLS, revokes default privileges from public-facing roles (and `service_role`), and grants only SELECT to `anon` and `authenticated` for rows marked public. No write role is granted in Phase 1.
- The existing homepage is not connected to the new API yet, so the approved UI and current preview behavior remain unchanged.

## Before enabling the endpoints

Review and apply the migration in the intended Supabase project, then deploy both functions. Configure each function with the project URL and a publishable/anon key; do not set a secret key for either public read function. Add initial `site_content` rows using an approved server-side process before expecting content results.

No order, inquiry, admin, or CMS write endpoints are implemented in this phase. The service-role client helper is only a server-side building block and must only be imported into trusted functions after authorization is implemented.

## Edge Function type checking

The Next.js build checks only the storefront TypeScript; `tsconfig.json` excludes `supabase/functions` because those files use Deno APIs and Deno's `npm:` imports. Install Deno, then run from the repository root:

```sh
deno check supabase/functions/public-catalog/index.ts supabase/functions/public-site-content/index.ts
```

This checks the two function entry points and their imported shared modules. Run it separately from `npm run build`.
