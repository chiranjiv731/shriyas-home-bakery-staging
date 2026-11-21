# Shriya's Home Bakery — Phase 1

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
- `lib/products.ts` — the eight screenshot menu items, prices, descriptions and serving units
- `lib/config.ts` — centralized bakery contact and social placeholders

Product photos use Unsplash image URLs. Replace the sample contact details, social profile, address and opening hours in `lib/config.ts` before launch.
