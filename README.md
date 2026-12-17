# Akshav Healthy Cafe — Cloud Kitchen Storefront & Management System

> Personal learning & production-structured project (`akshav-healthy-cafe`).

Built incrementally **one single feature at a time** (Frontend + Backend + PostgreSQL/Prisma DB).

## Architecture

- **Frontend (`client/`)**: React + TypeScript + Vite + Tailwind CSS + React Router
- **Backend (`server/`)**: Node.js + Express + TypeScript + Zod + Prisma ORM
- **Database (`docker-compose.yml`)**: PostgreSQL 16 with RBAC-ready schema (`Role`, `Permission`, `RolePermission`, `User`)
- **Code Quality**: ESLint 9 + Prettier + strict TypeScript across both `client/` and `server/`

## Implemented Features

- **Feature 1 — Storefront Home & Menu Catalogue**:
  - RBAC-ready Prisma PostgreSQL schema + Feature 1 models (`Category`, `Product`, `ProductVariant`, `ProductAddon`, `OfferBanner`, `CustomerReview`, `DeliveryConfig`)
  - Seed data for **Akshav Healthy Cafe** (Avocado Toast, Farmhouse / Paneer Onion / Herb-Grilled Chicken Healthy Pizzas, Banana Peanut Butter Dryfruit Shake, A2 Ghee Roasted Makhana, Chana & Coconut Snacks with `50g`, `100g`, `2 pieces`, `4 pieces` variants and add-ons)
  - Express API: `GET /api/health`, `GET /api/home`, `GET /api/categories`, `GET /api/products`, `GET /api/products/:slug`
  - Storefront Home Page (`/`) & Filterable Menu Catalogue (`/menu`) with Product Detail & Customization Modal

## Local Setup & Scripts

1. Install dependencies in root, `server/`, and `client/`:
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```
2. Configure environment files:
   - Copy `server/.env.example` to `server/.env`
   - Copy `client/.env.example` to `client/.env` (optional locally; Vite proxies `/api` to `127.0.0.1:4000`)
3. Start PostgreSQL, run migrations, and seed data:
   ```bash
   docker compose up -d
   npm run db:generate
   npm run db:migrate:deploy
   npm run db:seed
   ```
4. Run both backend (`http://localhost:4000`) and frontend (`http://localhost:5173`):
   ```bash
   npm run dev
   ```
5. Quality checks:
   ```bash
   npm run lint
   npm run format:check
   npm run typecheck
   npm run build
   ```

## Database Setup & Migrations (Prisma + PostgreSQL)

- **Foundational Entities**:
  - RBAC foundation: `Role`, `Permission`, `RolePermission`, `User`
  - Feature 1 storefront: `Category`, `Product`, `ProductVariant`, `ProductAddon`, `OfferBanner`, `CustomerReview`, `DeliveryConfig`
  - Future feature tables (`CustomerProfile`, `Address`, `Order`, `OrderItem`, `Payment`, `Coupon`, `InventoryItem`, `Subscription`, `PartyOrder`, `Expense`) will be added incrementally inside their respective feature branches.
- **Connection & Error Handling**:
  - [server/src/lib/prisma.ts](server/src/lib/prisma.ts) exports the singleton `prisma` client alongside `connectDatabase()`, `disconnectDatabase()`, and `checkDatabaseHealth()`.
  - [server/src/index.ts](server/src/index.ts) verifies PostgreSQL connectivity before listening and gracefully disconnects on `SIGINT` / `SIGTERM`.
  - [server/src/middleware/errorHandler.ts](server/src/middleware/errorHandler.ts) maps Prisma errors (`P2002`, `P2003`, `P2025`, `P1001`, `P2021`, initialization, and validation errors) to structured HTTP responses.
- **Migration Commands**:
  - Create & apply a new development migration: `npm run db:migrate`
  - Apply existing migrations (CI / staging / production): `npm run db:migrate:deploy`
  - Check migration sync status: `npm run db:migrate:status`
  - Seed initial data: `npm run db:seed`
  - Open Prisma Studio GUI: `npm run db:studio`

## Deployment Strategy (Hostinger Premium -> Hostinger VPS)

### Phase 1: Hostinger Website Premium (Affordable Initial Plan)

Hostinger's Website Premium shared plan serves static sites (`public_html/`) via Apache/LiteSpeed without native PostgreSQL or persistent Node.js daemons:

1. Host **PostgreSQL** on an affordable managed Postgres tier (e.g., Neon or Supabase) and the **Express API (`server/`)** on Render/Railway (or a low-cost Node host), setting `CLIENT_ORIGIN=https://yourdomain.com`.
2. Build the frontend with your production API URL:
   ```bash
   VITE_API_URL=https://api.yourdomain.com/api npm run build:client
   ```
3. Upload the contents of `client/dist/` (which automatically includes `client/public/.htaccess` for React Router SPA fallback) into Hostinger's `public_html/`.

### Phase 2: Migrating to Hostinger VPS (When Traffic Grows)

1. Provision PostgreSQL 16 + Node 22 + PM2 + Nginx on your Hostinger VPS.
2. Point `server/.env` `DATABASE_URL` to your VPS PostgreSQL instance and run `npx prisma db push`.
3. Either serve `client/dist/` directly via Nginx reverse-proxying `/api` to `127.0.0.1:4000`, or set `SERVE_CLIENT=true` in `server/.env` to serve both API and static frontend from Express (`node server/dist/index.js`).

## CI/CD Pipeline (GitHub Actions)

- **CI (`.github/workflows/ci.yml`)**: Runs on pushes to `main`, `feat/**`, `feature/**`, and pull requests to `main`:
  - `server-ci`: PostgreSQL 16 service container, `prisma validate`, `db:generate`, `db:push`, `db:seed`, `lint`, `format:check`, `typecheck`, `build`, and live API smoke tests.
  - `client-ci`: `lint`, `format:check`, `typecheck`, `build`, and `client-dist` artifact upload.
- **CD (`.github/workflows/cd.yml`)**: Builds and packages release artifacts on `main`, with optional environment-gated deploy hooks.
