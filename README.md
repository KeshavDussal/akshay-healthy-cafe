# Akshav Healthy Cafe — Cloud Kitchen Storefront & Management System

> Personal learning & production-structured project (`akshay-healthy-cafe`).

Built incrementally **one single feature at a time** (Frontend + Backend + PostgreSQL/Prisma DB).

## Architecture
- **Frontend (`client/`)**: React + TypeScript + Vite + Tailwind CSS
- **Backend (`server/`)**: Node.js + Express + TypeScript + Zod + Prisma ORM
- **Database (`docker-compose.yml`)**: PostgreSQL 16 with RBAC-ready schema (`Role`, `Permission`, `RolePermission`, `User`)

## Implemented Features
- **Feature 1 — Storefront Home & Menu Catalogue**:
  - RBAC-ready Prisma PostgreSQL schema + Feature 1 models (`Category`, `Product`, `ProductVariant`, `ProductAddon`, `OfferBanner`, `CustomerReview`, `DeliveryConfig`)
  - Seed data for **Akshav Healthy Cafe** (Avocado Toast, Farmhouse / Paneer Onion / Herb-Grilled Chicken Healthy Pizzas, Banana Peanut Butter Dryfruit Shake, A2 Ghee Roasted Makhana, Chana & Coconut Snacks with `50g`, `100g`, `2 pieces`, `4 pieces` variants and add-ons)
  - Express API: `GET /api/health`, `GET /api/home`, `GET /api/categories`, `GET /api/products`, `GET /api/products/:slug`
  - Storefront Home Page (`/`) & Filterable Menu Catalogue (`/menu`) with Product Detail & Customization Modal

## Local Setup
1. Start PostgreSQL:
   ```bash
   docker compose up -d
   ```
2. Push Prisma schema & seed database:
   ```bash
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```
3. Run backend (`http://localhost:4000`) and frontend (`http://localhost:5173`):
   ```bash
   npm run dev:server
   npm run dev:client
   ```

## CI/CD Pipeline (GitHub Actions)
- **CI (`.github/workflows/ci.yml`)**: Runs on pushes to `main` / `feat/**` / `feature/**` and pull requests to `main`:
  - `server-ci`: Starts a PostgreSQL 16 service container, validates and generates Prisma Client, pushes schema + seeds data, runs `tsc --noEmit` and `tsc`, and smoke-tests `/api/health`, `/api/home`, and `/api/products`.
  - `client-ci`: Runs `tsc --noEmit`, builds the Vite production bundle, and uploads `client/dist`.
- **CD (`.github/workflows/cd.yml`)**: Runs on pushes to `main` (and `workflow_dispatch`):
  - Packages `akshav-server-release` and `akshav-client-release` build artifacts.
  - Optional automated production deploys (set GitHub Repository Variables `ENABLE_VERCEL_DEPLOY=true` / `ENABLE_BACKEND_DEPLOY=true` and add `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `PROD_DATABASE_URL`, `BACKEND_DEPLOY_HOOK_URL`, and `VITE_API_URL`).
