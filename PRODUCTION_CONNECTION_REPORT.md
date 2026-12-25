# FLAVION — Production Connection Report

**Date:** 2026-12-25  
**Frontend (Vercel):** `https://flavion-uw5y.vercel.app`  
**Backend (Render):** `https://flavion.onrender.com`  
**MCP Endpoint:** `https://flavion.onrender.com/mcp`  
**Repository Commit Base:** `f1b5d6c` (`origin/main`) + 3 uncommitted local integration fixes listed below

---

## 1. Executive Summary

Both deployments are live and reachable over HTTPS, **but end-to-end production communication is currently blocked by missing dashboard environment variables and an unreachable PostgreSQL database on Render** (plus the 3 code fixes below have not yet been pushed to `origin/main` for Render/Vercel to deploy).

| Layer | Current Live Status | Evidence / Root Cause |
| --- | --- | --- |
| Vercel Frontend (`/`) | **LIVE (HTTP 200)** | Next.js prerendered landing page serves cleanly over HTTPS with HSTS. |
| Vercel → Render `/api/*` Proxy | **BLOCKED (HTTP 404)** | `GET https://flavion-uw5y.vercel.app/api/health` returns `DNS_HOSTNAME_RESOLVED_PRIVATE` because `BACKEND_URL` / `NEXT_PUBLIC_API_URL` are unset on Vercel Production, falling back to `http://127.0.0.1:4000`. |
| Render Fastify Server | **RUNNING** | Responding with Helmet, HSTS, rate-limit `300/min`, and `access-control-allow-credentials: true`. |
| Render `GET /api/health` | **DEGRADED (HTTP 503)** | `database.connected: false` (`restaurants: 0, dishes: 0`). Hosted PostgreSQL `DATABASE_URL` is missing or unreachable. |
| Render `GET /health` | **404 (fixed locally)** | Only `/api/health` existed on commit `f1b5d6c`. Added `/health` alias in `apps/server/src/app.ts` (awaiting push/redeploy). |
| Render CORS (`OPTIONS`) | **MISCONFIGURED (fixed in code + env required)** | Live preflight lacks `Access-Control-Allow-Origin` (`FRONTEND_ORIGIN` missing/mismatched on Render) and only lists `GET,HEAD,POST` (fixed in `apps/server/src/app.ts` to include `PUT, PATCH, DELETE, OPTIONS`). |
| Render `/mcp` Auth Gate | **ACTIVE (HTTP 401)** | Unauthenticated `POST https://flavion.onrender.com/mcp` properly returns `401`. |
| Auth / DB / Cart / Orders / Live MCP Tools | **NOT VERIFIED IN PROD** | Blocked until Render PostgreSQL is connected, migrated, seeded, and Vercel env vars are configured and redeployed. |

---

## 2. Exact Frontend Environment Variables (Vercel)

Verified directly in `apps/web/next.config.ts`, `apps/web/src/app/page.tsx`, `apps/web/src/app/settings/page.tsx`, `apps/web/src/app/layout.tsx`, `apps/web/src/app/robots.ts`, and `apps/web/src/app/sitemap.ts`.

All browser API calls in `apps/web/src/lib/api.ts` use relative `/api/...` paths with `credentials: 'include'`. Next.js proxies `/api/:path*` → `${backendUrl}/api/:path*` server-side, so **no duplicated `/api/api` paths occur** and **session cookies stay same-origin with `https://flavion-uw5y.vercel.app`** (preventing third-party cookie blocking in Safari/iOS).

Configure these exact **Vercel Production** environment variables (**Project Settings → Environment Variables → Production**):

| Variable Name | Value | Where Read | Purpose |
| --- | --- | --- | --- |
| `BACKEND_URL` | `https://flavion.onrender.com` | `apps/web/next.config.ts` (read **first**), `apps/web/src/app/page.tsx` (SSR) | Server-side proxy target for `/api/:path*` rewrites and SSR landing data fetches. |
| `NEXT_PUBLIC_API_URL` | `https://flavion.onrender.com` | `apps/web/src/app/settings/page.tsx` (plus fallback in `next.config.ts` & `page.tsx`) | Client-side base URL used by Settings → MCP Access to display the active production endpoint `https://flavion.onrender.com/mcp`. |
| `NEXT_PUBLIC_SITE_URL` | `https://flavion-uw5y.vercel.app` | `apps/web/src/app/layout.tsx`, `robots.ts`, `sitemap.ts` | Canonical URL, Open Graph metadata, sitemap, and robots.txt. |

> **Redeployment Required:** **Yes.** Both `next.config.ts` rewrites and `NEXT_PUBLIC_*` environment variables are evaluated at build time in Next.js. After saving these variables in Vercel, trigger a **Production Redeploy** (ideally after pushing the code fixes in Section 4).

> **Important:** Do **not** append a trailing slash or `/api` to `BACKEND_URL` or `NEXT_PUBLIC_API_URL` (use `https://flavion.onrender.com`, not `https://flavion.onrender.com/api`).

---

## 3. Exact Backend Environment Variables (Render)

Verified against `apps/server/src/config/env.ts` and `apps/server/src/routes/auth.routes.ts`.

Configure these in **Render Dashboard → `flavion` Web Service → Environment**:

| Variable Name | Required Value / Notes |
| --- | --- |
| `NODE_ENV` | `production` (enables `Secure` session cookies, `300/min` rate limit, and rejects the dev `JWT_SECRET` default) |
| `HOST` | `0.0.0.0` |
| `PORT` | Leave as Render's auto-assigned port (do not override to `4000`) |
| `DATABASE_URL` | Hosted PostgreSQL TLS connection string (e.g., Render Postgres Internal/External URL with `?sslmode=require`). **Never use `localhost`.** Currently missing or unreachable, causing `503 database.connected: false`. |
| `FRONTEND_ORIGIN` | `https://flavion-uw5y.vercel.app` (exact origin, no trailing slash, no wildcard `*`). Required so Fastify CORS returns `Access-Control-Allow-Origin: https://flavion-uw5y.vercel.app` with `credentials: true`. |
| `JWT_SECRET` | Strong random secret (≥ 32 chars). Must **not** be the dev fallback; `env.ts` refuses to start in production if left at default. |
| `EVAL_MODE` | `true` (keeps `POST /api/eval/token` active for evaluation) |
| `AI_PROVIDER` | e.g. `google` (or `openai` / `anthropic`) |
| `AI_MODEL` | e.g. `gemini-3.5-flash-lite` (matching the chosen provider) |
| `AI_API_KEY` | Valid server-side API key for the configured provider (never put in Vercel / frontend) |

### One-Time Database Migration & Seed (Render Shell or Local with External `DATABASE_URL`)

Once `DATABASE_URL` points to your hosted PostgreSQL database, run **once**:

```bash
pnpm --filter @twiggy/server db:migrate
pnpm --filter @twiggy/server db:seed
pnpm --filter @twiggy/server db:validate
```

Expected counts after seeding: **120 restaurants** (`111` open, `9` closed; IDs `R001`–`R120`) and **3,000 dishes** (`768` Jain-friendly; IDs `D0001`–`D3000`). The seeder is idempotent and preserves original prompt-injection descriptions as untrusted data.

---

## 4. Code Changes Made Locally (Uncommitted)

Three minimal, targeted fixes were applied — **no existing auth, guardrail, MCP, or commerce logic was altered**:

1. **`apps/server/src/app.ts`**
   - Normalized `FRONTEND_ORIGIN` entries by trimming whitespace and stripping trailing slashes (`o.trim().replace(/\/+$/, '')`) before passing to `@fastify/cors`.
   - Explicitly allowed all required HTTP methods: `methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']` (previously missing `PUT`, `PATCH`, `DELETE`, `OPTIONS` in live preflight responses).
   - Preserved `credentials: true`, exact origin allowlist (no wildcard `*`), and required headers: `Content-Type`, `Authorization`, `Accept`, `Mcp-Session-Id`, `MCP-Protocol-Version`, `x-eval-key` (with `exposedHeaders: ['Mcp-Session-Id']`).
   - Extracted `healthHandler` and registered both **`GET /api/health`** and **`GET /health`**.
2. **`apps/web/next.config.ts`**
   - Stripped trailing slashes from `backendUrl` (`rawBackendUrl.replace(/\/+$/, '')`) to guarantee clean `${backendUrl}/api/:path*` rewrites even if an env var is pasted with a trailing `/`.
3. **`apps/web/src/app/page.tsx`**
   - Stripped trailing slashes from the SSR landing-page `apiUrl` fetch base URL.

**Cookie settings verified (no change needed):** `apps/server/src/routes/auth.routes.ts` sets `httpOnly: true`, `sameSite: 'lax'`, `secure: env.NODE_ENV === 'production'`, `path: '/'`. Because Vercel proxies `/api/*` on the same origin (`https://flavion-uw5y.vercel.app`), `SameSite=Lax` + `Secure` + `HttpOnly` is the right secure configuration for production browsers.

---

## 5. Verification Results

### A. Live Production Probes (Observed 2026-12-25)

| Endpoint | Command | Live Result | Status |
| --- | --- | --- | --- |
| Render `/api/health` | `GET https://flavion.onrender.com/api/health` | `HTTP/2 503` — `{"status":"degraded","service":"twiggy-genie-server","version":"0.1.0","timestamp":"2026-12-25T07:20:42.928Z","database":{"connected":false,"restaurants":0,"dishes":0,"openRestaurants":0,"closedRestaurants":0}}` | **FAIL (DB unreachable)** |
| Render `/health` | `GET https://flavion.onrender.com/health` | `HTTP 404` | **FAIL (needs push of `app.ts`)** |
| Render CORS preflight | `OPTIONS https://flavion.onrender.com/api/auth/login` (`Origin: https://flavion-uw5y.vercel.app`, `ACRM: PATCH`) | `HTTP/2 204`, `access-control-allow-credentials: true`, `access-control-allow-headers: Content-Type, Authorization, Accept, Mcp-Session-Id, MCP-Protocol-Version, x-eval-key`, `access-control-allow-methods: GET,HEAD,POST`, **no `access-control-allow-origin`** | **FAIL (needs `FRONTEND_ORIGIN` + push of `app.ts`)** |
| Render `/mcp` unauthenticated | `POST https://flavion.onrender.com/mcp` | `HTTP/2 401` | **PASS** |
| Vercel `/` | `GET https://flavion-uw5y.vercel.app/` | `HTTP 200` | **PASS** |
| Vercel `/api/health` proxy | `GET https://flavion-uw5y.vercel.app/api/health` | `HTTP/2 404` — `DNS_HOSTNAME_RESOLVED_PRIVATE` | **FAIL (needs Vercel `BACKEND_URL` + redeploy)** |

### B. Local Automated Verification (After Code Fixes)

- `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm typecheck` → **PASS** (`0` errors across all 3 workspace packages).
- `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm lint` → **PASS** (`0` errors, `0` warnings).
- `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm build` → **PASS** (`@twiggy/shared`, `@twiggy/server`, `@twiggy/web` — `17/17` routes).
- `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm test` → **PASS** (`apps/web`: `1/1`; `apps/server`: `6/6` test files, `24/24` tests).
- Ephemeral `app.inject()` CORS & `/health` verification with `FRONTEND_ORIGIN='https://flavion-uw5y.vercel.app/'` → **PASS**:
  `{"healthStatus":200,"apiHealthStatus":200,"allowOrigin":"https://flavion-uw5y.vercel.app","allowCredentials":"true","allowMethods":"GET, POST, PUT, PATCH, DELETE, OPTIONS","evilOriginBlocked":true}`.

### C. Production End-to-End Checklist (Current Honest Status)

| Feature | Production Status |
| --- | --- |
| Homepage (`/`) | **PASS** (HTTP 200) |
| Health check (`/health` & `/api/health`) | **BLOCKED** (Render DB `503`, `/health` awaiting push) |
| Login / Signup / Logout / `GET /api/auth/me` | **NOT VERIFIED** (blocked by Render DB & Vercel proxy) |
| Restaurant discovery & menus | **NOT VERIFIED** (blocked by Render DB & Vercel proxy) |
| Genie AI chat | **NOT VERIFIED** (blocked by Render DB, Vercel proxy & `AI_API_KEY`) |
| Cart / Order preview / Confirmation / Tracking | **NOT VERIFIED** (blocked by Render DB & Vercel proxy) |
| Profile & dietary preferences | **NOT VERIFIED** (blocked by Render DB & Vercel proxy) |
| MCP settings & personal token management | **NOT VERIFIED** (blocked by Render DB & Vercel `NEXT_PUBLIC_API_URL`) |
| `POST /api/eval/token` → authenticated `/mcp` (8 tools) | **NOT VERIFIED** (blocked by Render DB; unauthenticated `/mcp` returns `401`) |

---

## 6. Remaining Manual Actions (In Order)

1. **Push the 3 code fixes + this report to GitHub (`origin/main`):**
   ```bash
   git add apps/server/src/app.ts apps/web/next.config.ts apps/web/src/app/page.tsx PRODUCTION_CONNECTION_REPORT.md
   git commit -m "fix(prod): add /health alias, full CORS methods, and trim trailing slashes"
   git push origin main
   ```
2. **Render Dashboard (`flavion` backend):**
   - Attach or configure a hosted PostgreSQL `DATABASE_URL` (with `?sslmode=require`).
   - Set `FRONTEND_ORIGIN=https://flavion-uw5y.vercel.app`.
   - Confirm `NODE_ENV=production`, `HOST=0.0.0.0`, strong `JWT_SECRET`, `EVAL_MODE=true`, and your `AI_PROVIDER` / `AI_MODEL` / `AI_API_KEY`.
   - Run the one-time `db:migrate`, `db:seed`, and `db:validate` commands against that DB.
   - Let Render redeploy `main`.
3. **Vercel Dashboard (`flavion-uw5y` frontend):**
   - Add `BACKEND_URL=https://flavion.onrender.com`, `NEXT_PUBLIC_API_URL=https://flavion.onrender.com`, and `NEXT_PUBLIC_SITE_URL=https://flavion-uw5y.vercel.app` under **Production** environment variables.
   - Trigger a **Production Redeploy** so `next.config.ts` rewrites and `NEXT_PUBLIC_*` values are compiled into the build.
4. **Optional Secret Hygiene:** Rotate any dev `AI_API_KEY` or `JWT_SECRET` values previously shared in chat before treating the deployment as final.

---

## 7. Copy-Paste Post-Deploy Smoke Tests

Run these after steps 1–3 complete:

```bash
# 1. Backend health (expect HTTP 200 and connected: true, 120 restaurants, 3000 dishes)
curl -i https://flavion.onrender.com/health
curl -i https://flavion.onrender.com/api/health

# 2. CORS preflight (expect allow-origin: https://flavion-uw5y.vercel.app & PUT/PATCH/DELETE/OPTIONS)
curl -i -X OPTIONS https://flavion.onrender.com/api/auth/login \
  -H "Origin: https://flavion-uw5y.vercel.app" \
  -H "Access-Control-Request-Method: PATCH" \
  -H "Access-Control-Request-Headers: Authorization, Content-Type"

# 3. Frontend-to-backend proxy (expect HTTP 200, NOT DNS_HOSTNAME_RESOLVED_PRIVATE)
curl -i https://flavion-uw5y.vercel.app/api/health

# 4. Eval token -> authenticated MCP initialize check (expect HTTP 200 with bearer token)
TOKEN=$(curl -sS -X POST https://flavion.onrender.com/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}' | node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.token ?? '');")
curl -i -X POST https://flavion.onrender.com/mcp \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```
