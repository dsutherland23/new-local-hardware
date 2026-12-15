# Island Builders Hardware — Jamaican Hardware Store E-Commerce Platform

A complete, modular, security-focused Business-to-Consumer (B2C) e-commerce web application built for a Jamaican hardware store in **Jamaican Dollars (JMD)** with **America/Jamaica** timezone support.

## Tech Stack
- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend & Database:** PostgreSQL (Supabase-compatible SQL schema in `migrations/0001_initial_schema.sql`), `pg` connection pooling, server-side API route handlers
- **Monetary Arithmetic:** Integer minor units (JMD cents) — zero floating-point math for prices, discounts, or GCT
- **Documents & Bulk Operations:** `pdf-lib` (JMD Invoices & Receipts), `xlsx` (CSV & Excel bulk product import/export)
- **Testing:** Vitest (`pnpm test`)

## Quick Start (Local Development)

1. **Install dependencies & initialize local PostgreSQL:**
   ```bash
   pnpm install
   pnpm db:init
   ```
2. **Run database migrations & seed realistic Jamaican hardware data:**
   ```bash
   pnpm db:migrate
   pnpm db:seed
   ```
3. **Start the development server:**
   ```bash
   pnpm dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Seeded Demo Accounts
| Role | Email | Password |
|---|---|---|
| Super Administrator | `admin@islandbuildersja.com` | `Admin1234!` |
| Store Manager | `manager@islandbuildersja.com` | `Manager1234!` |
| Sales & Fulfilment Staff | `staff@islandbuildersja.com` | `Staff1234!` |
| Registered Customer | `marcus.brown@example.com` | `Customer1234!` |

**Sample Promo Codes:**
- `BUILD10` — 10% off orders over J$15,000 (capped at J$10,000)
- `PAINT1500` — J$1,500 off Paint and Accessories orders over J$5,000

## Core Capabilities Implemented
- **Storefront & Catalogue:** 10 hardware departments (strictly excluding Tiles & Flooring), simple & variable products, 12 selling units (including fractional units), live non-AI DB search suggestions, department/brand/price/stock/sale filters, sorting, pagination, image zoom, and SEO (`sitemap.xml`, `robots.txt`, JSON-LD).
- **Cart, Checkout & Payments:** Persistent guest & customer carts, server-authoritative pricing & GCT (15% / exempt / inclusive or exclusive), all 14 Jamaican parishes with community rates & heavy-item handling, Hosted Card Payment Gateway (with signed HMAC-SHA256 webhook verification & Sandbox Simulator), Direct Bank Transfer with private proof upload, and Pay on Pickup.
- **Transactional Inventory:** PostgreSQL `SELECT ... FOR UPDATE` row locking prevents overselling and negative inventory; automatic reservation expiry, exact-once deduction on confirmation, and audited manual adjustments.
- **Customer Dashboard:** Order history, order tracking, wishlist, saved Jamaican delivery addresses, downloadable PDF invoices and receipts, profile & password security.
- **Administration Dashboard (`/admin`):** Role-based access control (`super_admin`, `store_manager`, `sales_fulfilment_staff`), financial overview distinguishing paid vs unpaid & refunded totals, product & bulk CSV/Excel import/export, inventory management, order fulfilment & refunds, promotions, parish delivery settings, CMS pages & banners, contact enquiries, CSV/printable reports, staff management, audit logs, and system health.

## Production Deployment & Backups
1. Provision a managed PostgreSQL database (e.g. **Supabase** or **Neon**) and set `DATABASE_URL` in your hosting environment (e.g. **Vercel**).
2. Run `pnpm db:migrate` against production.
3. Configure `APP_SECRET`, `PAYMENT_GATEWAY_PROVIDER`, `PAYMENT_WEBHOOK_SECRET`, and `EMAIL_PROVIDER` / `RESEND_API_KEY`.
4. **Backup & Recovery:** Schedule automated daily `pg_dump` snapshots (or enable Point-in-Time Recovery on Supabase/Neon) and periodically test restoration into a staging database:
   ```bash
   pg_dump "$DATABASE_URL" -Fc -f backup-$(date +%F).dump
   pg_restore --clean --if-exists -d "$STAGING_DATABASE_URL" backup-YYYY-MM-DD.dump
   ```
