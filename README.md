# Pak & Send shipping application

A tablet-first customer shipping flow and staff operations dashboard for Pak & Send / Courier Copenhagen. The app is deliberately independent of the existing WordPress site and is ready to deploy to Vercel under `app.pakogsend.dk`.

**Continuing the work on another computer, or as a new person?** Start with [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): accounts, setup, and how changes and new app versions go live.

## What is included

- Seven-step guest shipment wizard with refresh-safe non-sensitive progress, multi-parcel calculations, customs-aware contents, live carrier quotes, review, booking, and confirmation.
- Server-authoritative quote and shipment APIs with Zod validation and idempotency protection. Quotes and bookings call the real Shipmondo API v3 whenever credentials are configured and `SHIPMONDO_MOCK_MODE` is not `true`; otherwise both fall back to the built-in mock rates.
- Pak & Send's own published price lists decide what the customer pays, exactly as printed and with nothing added: the Denmark list (pickup point and home weight classes) and the abroad list (one price per zone and weight class: Europe 1, Europe 2, Norway/Switzerland/Liechtenstein, rest of world, Faroe Islands, Greenland), picked by the recipient's country. Each shop location keeps its own copy of both lists on its tablet and can change every price, for all carriers or for one carrier (Admin → Settings → Location). The defaults are in `src/lib/carrierRates.ts` and `mobile/src/lib/abroadRates.ts`.
- A configurable pricing engine (percentage/fixed markup, minimum margin, minimum price, rounding) is only used for a parcel the price lists have no price for, on top of Shipmondo's real `/quotes/list` price or, where Shipmondo can't estimate a route (flagged `estimated: true` in quote metadata), on top of a rough per-kg figure. The actual carrier cost is always re-confirmed as the authoritative purchase price once a shipment is booked.
- Home vs. Service point (pickup point) is a real choice in the wizard's Parcel step. It drives which Shipmondo product gets booked (`service_point_available` on `/products`, `automatic_select_service_point` on `/shipments`); the weight-class picker itself is carrier-independent (Pak & Send's own price list applies the same everywhere).
- Staff dashboard, shipment list/detail, pricing calculator, carriers, customers, settings, and printer setup screens. The printer settings page live-tests the Shipmondo connection and lists registered Print Client printers.
- PostgreSQL/Prisma schema covering stores, users, customers, shipments, parcels, items, quotes, pricing, carriers, printers, payments, and settings.
- Server-only Shipmondo client boundary (`src/lib/shipmondo/`) implementing HTTP Basic auth and the verified API v3 shapes for account, products, shipments, labels, and printers.
- Automated tests for critical weight, pricing, rounding, and customs logic.

## Local development

```bash
npm install
copy .env.example .env
npm run dev
```

Open `http://localhost:3000` for the customer app or `/admin` for the development dashboard.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `SHIPMONDO_API_USERNAME` | Server-side Shipmondo username |
| `SHIPMONDO_API_KEY` | Server-side Shipmondo API key |
| `SHIPMONDO_API_BASE_URL` | Verified API v3 base URL |
| `SHIPMONDO_MOCK_MODE` | Set `true` until live integration is configured |
| `APP_URL` | Public application URL |
| `AUTH_SECRET` | Signs the staff login session |
| `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The staff login |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Message Center database (Upstash Redis, added by Vercel Storage) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Mailbox that sends the Message Center e-mails |

Never prefix credentials with `NEXT_PUBLIC_`. `.env` files are ignored; `.env.example` is intentionally tracked.

## Database

Create a PostgreSQL database, set `DATABASE_URL`, then run:

```bash
npm run db:generate
npm run db:push
```

The intended defaults are documented in `prisma/seed.ts`. Wire this blueprint into an executable seed once a database/provider has been selected.

## Quality checks

```bash
npm run lint
npm test
npm run build
```

## Architecture

```text
src/app/                 App Router pages and validated route handlers
src/components/customer Customer-only wizard UI (never renders internal cost)
src/components/admin    Staff-only operational views
src/lib/shipping.ts     Weight, pricing, customs, and mock quote domain logic
src/lib/shipmondo/      Server-only integration boundary
prisma/schema.prisma    PostgreSQL production data model
```

The browser submits only a quote ID. The shipment endpoint recreates available quotes on the server and chooses the authoritative price. Purchase prices remain in the server/admin domain.

## Mock mode

Keep `SHIPMONDO_MOCK_MODE=true` while credentials are unavailable. Customer pages never announce mock data; admins see a development-mode badge, which switches to a live-mode badge once Shipmondo is configured and reachable. Mock shipment references and tracking numbers are non-production data.

## Shipmondo integration

`src/lib/shipmondo/` wraps the verified Shipmondo API v3 (`https://sandbox.shipmondo.com/api/public/v3` for sandbox, `https://app.shipmondo.com/api/public/v3` for production — both use HTTP Basic auth with the API username/key from *Settings → API access*):

- `client.ts` — the authenticated HTTP wrapper.
- `account.ts`, `products.ts` — read the store profile and the carrier/product/service catalogue available on the account for a given destination.
- `quotes.ts` — picks one bookable product per carrier for a route, prices it via the real, non-committing `POST /quotes/list` endpoint where Shipmondo can estimate it, and falls back to an interim internal formula (clearly flagged `estimated: true`) for the carrier/route combinations it can't (e.g. DHL Express and UPS on several routes in this sandbox account — a real, documented API limitation, not a bug). Tags each quote with the real `product_code`/`service_codes` needed to book it, and with the product's own `customs_declaration_required` flag from `/products` (the `requiresCustoms` field in quote metadata) — this, not a country-list guess, is what determines whether the wizard shows the customs step.
- `shipments.ts` — builds a real `parties`/`parcels`/`customs` request from a `ShipmentDraft` and books it via `POST /shipments`. Customs is sent whenever the booked product's `customs_declaration_required` is true — this applies to Documents shipments too (sent with `export_reason: 'documents'`), not just Goods, matching Shipmondo's own customs rules. Booking fails with a clear message rather than sending fabricated customs data when a required commodity code is missing. Shipments can be cancelled with `PUT /shipments/{id}/cancel`.
- `printers.ts` — lists printers registered through the Shipmondo Print Client.

The wizard's quote step shows Shipmondo's real estimated price wherever available and books exactly once, at confirmation, recording Shipmondo's real booked price as the authoritative cost.

## Vercel deployment

Import the GitHub repository into Vercel, set the environment variables in each target environment, attach a PostgreSQL-compatible database, run the Prisma deployment step, and add `app.pakogsend.dk` as the project domain. Do not point or modify the WordPress deployment.

## Production checklist

- Configure PostgreSQL and migrations; replace the seed blueprint with an executable seed.
- Add Auth.js (or equivalent) and protect `/admin` plus every admin API on the server.
- Pak & Send's real price list (domestic Collect/Home + international zone pricing) is now wired into `carrierRates.ts` and applied the same across all carriers. Still open: the Værdiforsendelse (declared-value insurance) add-on was deliberately deferred, and the Europe 1/Europe 2 country lists were transcribed from the price sheet's footnote — worth a spot check against a live non-EU booking.
- The wizard's Customs step (contents description, value, HS/commodity code) now appears whenever Shipmondo's own `customs_declaration_required` says the destination/product needs it, for Documents as well as Goods — validate this against a real non-EU sandbox booking (e.g. DK → US/GB) once real customs-required carriers are reachable.
- Replace in-memory idempotency with the unique database key in a transaction.
- Add durable rate limiting, structured log transport, payment, email, and privacy/retention policies.
- Perform live printer testing through Shipmondo Print Client with the Zebra/ZPL setup, and swap sandbox credentials for production ones (`https://app.shipmondo.com/api/public/v3`).
