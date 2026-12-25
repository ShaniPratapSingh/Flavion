# FLAVION — Production 500 Error Investigation Report

**Date:** 2026-12-25  
**Frontend (Vercel):** `https://flavion-uw5y.vercel.app`  
**Backend (Render):** `https://flavion.onrender.com`

---

## 1. Executive Summary & Live Findings

**Good news first:** The Vercel → Render `/api/*` proxy is **now fixed and forwarding live traffic** (no more `404 DNS_HOSTNAME_RESOLVED_PRIVATE`).

**Current live blocker:** Every **database-backed** route on Render fails, while every **non-database** route succeeds:

| Endpoint | Live Vercel | Live Render | Interpretation |
| --- | --- | --- | --- |
| `GET /api/health` | `503` (`connected: false`) | `503` (`connected: false`) | Proxy works; Prisma query fails on Render DB. |
| `GET /health` | — | `503` (`connected: false`) | Same DB failure (`prisma.restaurant.count()`). |
| `GET /api/restaurants?limit=1` | `500 INTERNAL_ERROR` | `500 INTERNAL_ERROR` | **Not login-specific** — catalog query fails too. |
| `POST /api/auth/login` (invalid creds) | `500 INTERNAL_ERROR` | `500 INTERNAL_ERROR` | Route exists; fails on `prisma.user.findUnique()`. |
| `POST /api/auth/register` (`{}`) | — | `400 VALIDATION_ERROR` | Route & Zod validation healthy (fails before DB). |
| `GET /api/auth/me` (no cookie) | — | `401 UNAUTHORIZED` | Auth guard healthy (fails before DB). |
| `OPTIONS /api/auth/login` (`Origin: https://flavion-uw5y.vercel.app`) | — | `204` (`GET, POST, PUT, PATCH, DELETE, OPTIONS`, **missing `access-control-allow-origin`**) | `FRONTEND_ORIGIN` still not matching Vercel URL (non-blocking for same-origin Vercel proxy, needed for direct CORS). |

---

## 2. Root Cause Analysis (Eliminating Non-Causes)

1. **NOT `loginUser()`, `verifyPassword()`, or `scrypt`:** `GET /api/restaurants?limit=1` and `GET /api/health` fail with the same database error before any auth logic runs.
2. **NOT `JWT_SECRET`:** `loginUser()` issues SHA-256 hashed opaque tokens stored in `api_access_tokens` (it does not sign JWTs), and `apps/server/src/config/env.ts` already enforces a non-default `JWT_SECRET` in production before Fastify starts listening. Since Render is serving HTTP traffic, `JWT_SECRET` passed startup validation.
3. **NOT Prisma schema/migration drift in code:** Local `prisma migrate status` reports all **3 sequential non-destructive migrations** are applied and up to date (`20261223194514_init`, `20261224024000_phase2_diet_phone_session`, `20261224024600_phase3_order_engine_guardrails`).
4. **NOT missing Prisma Client generation:** `apps/server/package.json` runs `prisma generate && tsc -p tsconfig.json` during `build`.
5. **ACTUAL cause scope (PostgreSQL on Render):** Either:
   - **`P2021` (Table does not exist — most likely):** Render's `start` command (`node dist/src/index.js`) does **not** automatically run `prisma migrate deploy` or `prisma db seed`. A newly provisioned hosted PostgreSQL database on Render has **zero tables** until migrations are applied.
   - **`P1000` / `P1001` / `P1003` / `P1011`:** Hosted `DATABASE_URL` credentials, internal/external host mismatch, database name, or SSL mode (`?sslmode=require`) is rejected.
   - **Why it showed opaque `500`:** Previously, `apps/server/src/app.ts` swallowed the Prisma error code in `/api/health` and returned generic `500 INTERNAL_ERROR` in the global error handler.

---

## 3. Code Changes Applied (Non-Destructive, No Secrets Exposed)

1. **`packages/shared/src/errors.ts`** — Added `SERVICE_UNAVAILABLE` error code.
2. **`packages/shared/src/schemas.ts`** — Added optional safe diagnostic fields `errorCode?: string` and `reason?: string` on `healthResponseSchema.database` (never contains `DATABASE_URL`, credentials, hostnames, or SQL).
3. **`apps/server/src/errors/prisma-error.ts`** *(new)* — Classifies Prisma connection/schema failures (`P1000`, `P1001`, `P1002`, `P1003`, `P1011`, `P1017`, `P2021`, `P2022`, `PrismaClientInitializationError`, `PrismaClientRustPanicError`) into safe operator messages and HTTP `503`.
4. **`apps/server/src/app.ts`** —
   - Global error handler logs `{ prismaCode, prismaReason, errName, requestId }` and returns `503 SERVICE_UNAVAILABLE` instead of opaque `500 INTERNAL_ERROR` for DB connectivity/schema errors.
   - `/api/health` and `/health` log `prismaCode` / `prismaReason` and include those safe non-sensitive fields in the `503` payload when degraded.
5. **`apps/server/tests/auth-diagnostic.test.ts`** *(new)* — Diagnostic test suite verifying:
   - PostgreSQL connectivity (`SELECT 1`), all **15** required public tables, and `/api/health` returning `200` with `120` restaurants / `3,000` dishes.
   - Safe `503` classification for `P2021` and `P1001` without leaking secrets/URLs.
   - `POST /api/auth/login` with invalid credentials returns `401 UNAUTHORIZED` (never `500` or `404`).
   - Full cycle: register → valid login → `GET /api/auth/me` session persistence across requests → `POST /api/auth/logout` revocation → `401` after logout.
   - Presence of seeded `demo@twiggy.local` (`role: USER`) in the active database (without printing credentials).

All eight MCP tools, `/mcp` authentication, `POST /api/eval/token`, and all safety guardrails are preserved untouched.

---

## 4. Verification Results (Local)

- `pnpm --filter @twiggy/shared build` → **PASS**
- `pnpm --filter @twiggy/server build` (`prisma generate && tsc -p tsconfig.json`) → **PASS** (Prisma Client v6.19.3)
- `pnpm exec prisma migrate status` (local DB) → **PASS** (`3 migrations found`, `Database schema is up to date!`)
- `pnpm typecheck` → **PASS** (0 errors across all 3 packages)
- `pnpm lint` → **PASS** (0 errors, 0 warnings)
- `pnpm --filter @twiggy/server test` → **PASS** (**7/7 test files, 29/29 tests**, including `tests/auth-diagnostic.test.ts` and `tests/security-redteam.test.ts`)

**Production login verification status:** **NOT YET FIXED / BLOCKED** until the hosted Render PostgreSQL database is migrated/seeded (or connection issue resolved per `errorCode`).

---

## 5. Exact Render Logs & Next Steps

### A. If You Want to Inspect Current Render Logs Immediately
Open **Render Dashboard → `flavion` Web Service → Logs** and share only the lines matching:
- `"Health check database failure"` (look for `err.code`, e.g. `P2021`, `P1000`, `P1001`, `P1011`)
- `"Unhandled request error"` (on `req-6`, `req-7`, `req-c`, or `req-d`)

*(Do **not** paste `DATABASE_URL`, passwords, `JWT_SECRET`, or API keys.)*

### B. Apply Non-Destructive Migrations & Seed Once on Render
Run against your hosted Render `DATABASE_URL` (from **Render Shell**, or from your laptop using the Render PostgreSQL **External Database URL** with `?sslmode=require`):

```bash
pnpm --filter @twiggy/server db:migrate   # runs prisma migrate deploy (non-destructive)
pnpm --filter @twiggy/server db:seed      # idempotently inserts 120 restaurants, 3,000 dishes, and demo@twiggy.local
pnpm --filter @twiggy/server db:validate  # verifies dataset integrity
```

Do **not** run `prisma migrate reset` or `--force-reset`.

### C. Push Diagnostic Patch (Optional, Recommended)
Once pushed and deployed to Render, `GET https://flavion.onrender.com/api/health` will immediately return the exact safe Prisma `errorCode` (`P2021` vs `P1001` vs `P1000`) and `reason` if the DB is still degraded, and `POST /api/auth/login` will return `503 SERVICE_UNAVAILABLE` instead of opaque `500` during DB outages:

```bash
git add packages/shared/src/errors.ts packages/shared/src/schemas.ts apps/server/src/errors/prisma-error.ts apps/server/src/app.ts apps/server/tests/auth-diagnostic.test.ts PRODUCTION_500_INVESTIGATION_REPORT.md
git commit -m "fix(server): classify Prisma DB/schema errors as 503 and add auth diagnostic suite"
git push origin main
```

Also set `FRONTEND_ORIGIN=https://flavion-uw5y.vercel.app` (no trailing slash) in Render Environment so direct CORS preflights succeed.
