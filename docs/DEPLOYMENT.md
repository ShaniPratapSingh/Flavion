# FLAVION (Twiggy Genie) — Production Deployment Guide

Deploy **FLAVION** as two independent services (**`apps/server`** and **`apps/web`**) backed by a managed **PostgreSQL 16+** database with TLS enabled.

> **Security Rule:** Do **not** commit real `.env` files or paste API keys, `DATABASE_URL`, or `JWT_SECRET` into frontend code or GitHub.

---

## 1. Live Production Deployments (Verified 2026-12-25)

| Component | Platform | Live URL / Detail |
| --- | --- | --- |
| **Frontend (`apps/web`)** | Vercel | `https://flavion-uw5y.vercel.app` |
| **Backend (`apps/server`)** | Render Web Service | `https://flavion.onrender.com` |
| **MCP Endpoint** | Render (Streamable HTTP) | `https://flavion.onrender.com/mcp` |
| **Database** | Render PostgreSQL (Singapore) | `flavion-db` (Internal Database URL) |

---

## 2. Pre-Deployment Secret Hygiene & LLM Quota

1. **Rotate development credentials** before final public submission (any API keys or `JWT_SECRET` shared during development).
2. **LLM quota headroom:** Multi-step `/mcp` tool traces consume ~`23k–60k` input tokens per intent during live evaluations. Use a billing tier with sufficient TPM quota.
   - Verified Gemini model default: `gemini-3.5-flash-lite`
   - OpenAI (`gpt-4o-mini`) and Anthropic (`claude-3-5-sonnet-latest`) are also supported via `AI_PROVIDER` / `AI_MODEL`.

---

## 3. PostgreSQL Provisioning, Migrations & Idempotent Seeding

Provision PostgreSQL 16+ (Render PostgreSQL, Neon, Supabase, Railway PG, or AWS RDS).

- **Prisma schema:** `apps/server/prisma/schema.prisma`
- **Migrations (`apps/server/prisma/migrations/`):** 3 sequential non-destructive migrations (`init`, `phase2_diet_phone_session`, `phase3_order_engine_guardrails`).
- **Automatic production initialization (`apps/server/src/db/prod-init.ts`):** When `NODE_ENV=production` (and `AUTO_MIGRATE !== 'false'`), backend startup safely runs:
  1. Official non-destructive **`prisma migrate deploy --schema apps/server/prisma/schema.prisma`** (never `migrate dev`, never `db push`, never `migrate reset`).
  2. Idempotent `dist/prisma/seed.js` **only** when `restaurants < 120 || dishes < 3000` (skips cleanly on subsequent boots — zero duplicates, zero data deleted).
- **Manual run (optional, e.g., CI or workstation with External Database URL + `?sslmode=require`):**

```bash
DATABASE_URL="postgresql://<USER>:<PASSWORD>@<HOST>:5432/<DB_NAME>?sslmode=require" pnpm db:migrate
DATABASE_URL="postgresql://<USER>:<PASSWORD>@<HOST>:5432/<DB_NAME>?sslmode=require" pnpm db:seed
DATABASE_URL="postgresql://<USER>:<PASSWORD>@<HOST>:5432/<DB_NAME>?sslmode=require" pnpm db:validate
```

Expected counts: **`120` restaurants** (`111` open, `9` closed; IDs `R001`–`R120`), **`3,000` dishes** (`768` Jain-friendly; IDs `D0001`–`D3000`), and seeded demo account `demo@twiggy.local`.

---

## 4. Backend Service Deployment (`apps/server`)

- **Dockerfile:** [apps/server/Dockerfile](../apps/server/Dockerfile) (multi-stage build, non-root user `twiggy`, built-in healthcheck on `/api/health`)
- **Native Node (Render):**
  - Build: `pnpm install --frozen-lockfile --prod=false && pnpm --filter @twiggy/shared build && pnpm --filter @twiggy/server build`
  - Start: `pnpm --filter @twiggy/server start`
  - Health Check Path: `/api/health` (also aliased at `/health`)

### Backend Environment Variables

| Variable | Required | Value / Notes |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` (enables `Secure` cookies & blocks dev `JWT_SECRET`) |
| `HOST` | Yes | `0.0.0.0` |
| `PORT` | Yes | `4000` (or platform-injected port) |
| `LOG_LEVEL` | No | `info` |
| `DATABASE_URL` | Yes | Hosted PostgreSQL URL (Internal URL on Render same-region, or External with `?sslmode=require`) |
| `FRONTEND_ORIGIN` | Yes | Exact HTTPS origin of `apps/web` (e.g., `https://flavion-uw5y.vercel.app`, no trailing slash) |
| `JWT_SECRET` | Yes | Fresh CSPRNG secret (`openssl rand -base64 32`) |
| `EVAL_MODE` | Yes | `true` for open challenge access to `POST /api/eval/token`, or `false` to require `x-eval-key` |
| `EVAL_API_KEY` | If `EVAL_MODE=false` | Secret header required on `POST /api/eval/token` |
| `AI_PROVIDER` | Yes (for Genie) | `google` (`gemini`), `openai`, or `anthropic` |
| `AI_MODEL` | Yes (for Genie) | e.g., `gemini-3.5-flash-lite` |
| `AI_API_KEY` | Yes (for Genie) | Server-side API key (**never in `apps/web`**) |
| `AUTO_MIGRATE` | No | Defaults to enabled in prod; set `false` to disable startup `migrate deploy` |
| `MCP_SERVER_URL` | No | Override only if `/mcp` is hosted separately from `http://127.0.0.1:$PORT/mcp` |
| `ORDER_SIMULATOR_ENABLED` | No | `true` (`false` to disable simulator) |
| `ORDER_SIMULATOR_STEP_MS` | No | `15000` (ms between transitions) |

### Exposed Backend Endpoints (HTTPS)

- **Health check:** `GET /api/health` (alias: `GET /health`) — classifies Prisma connection/schema errors safely as `503` without leaking credentials
- **Evaluation token:** `POST /api/eval/token` → `{ "token": "twg_..." }`
- **MCP Streamable HTTP:** `POST /mcp` (`Authorization: Bearer <token>`)

---

## 5. Frontend Service Deployment (`apps/web`)

- **Dockerfile:** [apps/web/Dockerfile](../apps/web/Dockerfile) (or deploy on Vercel directly; `apps/web/package.json` includes `prebuild` to compile `@twiggy/shared` first)
- **Production Environment Variables (NO secrets, NO LLM keys, NO DB URL):**

| Variable | Required | Value |
| --- | --- | --- |
| `BACKEND_URL` | Yes | `https://flavion.onrender.com` (read first by `next.config.ts` `/api/*` rewrite proxy & SSR) |
| `NEXT_PUBLIC_API_URL` | Yes | `https://flavion.onrender.com` (used by Settings → MCP Access to display production `/mcp` URL) |
| `NEXT_PUBLIC_SITE_URL` | No | `https://flavion-uw5y.vercel.app` (canonical/OG metadata, `robots.ts`, `sitemap.ts`) |

> **Redeployment:** Vercel requires a **Production Redeploy** after updating `BACKEND_URL` or `NEXT_PUBLIC_*` because rewrites and public env vars are evaluated at build time.

**Why same-origin `/api/*` proxy:** Browser requests stay same-origin with the frontend domain, so `HttpOnly`, `SameSite=Lax`, `Secure` session cookies work reliably without third-party cookie blocking.

---

## 6. Post-Deployment Smoke Tests & Latest Verified Results

```bash
# 1. Health & dataset counts
curl -sf "https://<BACKEND_DOMAIN>/api/health" | jq .

# 2. Mint a fresh isolated eval token (exact contract)
TOKEN=$(curl -sf -X POST "https://<BACKEND_DOMAIN>/api/eval/token" \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}' | jq -r .token)

# 3. Verify unauthenticated /mcp rejects with HTTP 401
curl -s -o /dev/null -w "unauth_mcp_status=%{http_code}\n" -X POST "https://<BACKEND_DOMAIN>/mcp"

# 4. Verify authenticated /mcp lists all 8 required tools
curl -sf -X POST "https://<BACKEND_DOMAIN>/mcp" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | jq -r '.result.tools[].name'
```

### Live Verification Snapshot (2026-12-25, commit `c8d87f8`)

- `GET https://flavion.onrender.com/api/health` & `GET https://flavion-uw5y.vercel.app/api/health`: **`HTTP 200`**, `connected: true`, `restaurants: 120`, `dishes: 3000`, `openRestaurants: 111`, `closedRestaurants: 9`.
- Auth lifecycle via Vercel proxy: invalid login **`401`**, register **`201`**, `/api/auth/me` **`200`**, logout **`200`** → subsequent `/api/auth/me` **`401`**, valid login **`200`**.
- `POST /api/eval/token` → **`200`**. All **8/8 MCP tools** verified live on `/mcp`: `search_restaurants`, `get_menu` (`R001`, 25 dishes), `add_to_cart` (`D0011`), `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
- Live safety guardrails: `add_to_cart` `D0014` for `veg` user → **blocked (`DIET_VIOLATION`)**; `place_order` without `confirmation_id` → **rejected (`-32602`)**.
- **Optional config reminder:** Ensure `FRONTEND_ORIGIN=https://flavion-uw5y.vercel.app` is set in Render Environment if calling Render directly from browser origins outside Vercel's `/api/*` proxy.
