# Twiggy Genie — Production Deployment Guide

Twiggy Genie is designed to deploy as **two independent services** backed by a managed **PostgreSQL** database:

| Service | Package | Dockerfile | Recommended Hosts |
| --- | --- | --- | --- |
| **Commerce API + `/mcp` Server + Genie Agent** | `apps/server` | `apps/server/Dockerfile` | Railway, Render, Fly.io, Google Cloud Run |
| **Next.js 15 Frontend** | `apps/web` | `apps/web/Dockerfile` | Vercel, Railway, Render, Cloud Run |
| **Database** | PostgreSQL 16+ | Managed PG / `docker-compose.yml` | Neon, Supabase, Railway PG, RDS |

---

## 1. Provision PostgreSQL

1. Create a PostgreSQL 16+ database (TLS enabled in production: `?sslmode=require`).
2. Note the connection string as `DATABASE_URL`.
3. Run migrations and seed idempotently from CI or a one-off release command:

```bash
DATABASE_URL="postgresql://..." pnpm db:migrate
DATABASE_URL="postgresql://..." pnpm db:seed
DATABASE_URL="postgresql://..." pnpm db:validate
```

Confirm output reports `restaurants=120 (open=111, closed=9), dishes=3000 (jain=768)` and `ok: true`.

---

## 2. Backend Service Deployment (`apps/server`)

### Required Environment Variables

| Variable | Example / Notes |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | `4000` (or platform-injected port) |
| `HOST` | `0.0.0.0` |
| `DATABASE_URL` | `postgresql://user:pass@host:5432/twiggy_genie?sslmode=require` |
| `FRONTEND_ORIGIN` | `https://your-web-domain.com` (comma-separated if multiple origins) |
| `JWT_SECRET` | Cryptographically random 32+ char secret |
| `EVAL_MODE` | `true` to allow challenge eval harness `POST /api/eval/token`, or `false` to require `x-eval-key` |
| `EVAL_API_KEY` | Strong secret header required when `EVAL_MODE=false` |
| `AI_PROVIDER` | `google`, `openai`, or `anthropic` |
| `AI_MODEL` | e.g. `gemini-2.5-flash`, `gpt-4o-mini`, `claude-3-5-sonnet-latest` |
| `AI_API_KEY` | Provider API key (**server-side only — never expose to frontend**) |
| `ORDER_SIMULATOR_ENABLED` | `true` (or `false` if external fulfillment triggers transitions) |
| `ORDER_SIMULATOR_STEP_MS` | `15000` (demo pace; increase for slower progression) |

### Production Endpoints

- **Health check:** `GET https://api.your-domain.com/api/health`
- **Evaluation token endpoint:** `POST https://api.your-domain.com/api/eval/token`
- **MCP Streamable HTTP endpoint (HTTPS):** `POST https://api.your-domain.com/mcp`

> **HTTPS & Secure Transport:** Terminate TLS at your platform ingress / load balancer. Session cookies automatically set `Secure`, `HttpOnly`, and `SameSite=Lax` when `NODE_ENV=production`. External MCP clients **must** send `Authorization: Bearer <token>` over HTTPS.

---

## 3. Frontend Service Deployment (`apps/web`)

### Required Environment Variables

| Variable | Value |
| --- | --- |
| `BACKEND_URL` | `https://api.your-domain.com` (used by `next.config.ts` server-side `/api/*` rewrite proxy & SSR) |
| `NEXT_PUBLIC_API_URL` | `https://api.your-domain.com` (fallback if `BACKEND_URL` omitted) |

**No LLM API keys or database credentials belong in `apps/web`.**

### CORS & Cookie Alignment

- Because `apps/web/next.config.ts` rewrites `/api/*` → `${BACKEND_URL}/api/*`, browser requests stay **same-origin** with the frontend host, avoiding cross-site cookie issues in Safari/Chrome.
- Set `FRONTEND_ORIGIN` on the backend to your exact frontend HTTPS URL (e.g., `https://twiggy-genie.vercel.app`) plus any allowed MCP Inspector origin if calling directly from a browser.

---

## 4. Verifying a Live Deployment

```bash
# 1. Health & dataset counts
curl -sf https://api.your-domain.com/api/health | jq .

# 2. Mint a fresh isolated eval token (exact contract)
TOKEN=$(curl -sf -X POST https://api.your-domain.com/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}' | jq -r .token)

# 3. Verify unauthenticated /mcp returns HTTP 401
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://api.your-domain.com/mcp

# 4. Verify authenticated /mcp lists all 8 tools
curl -sf -X POST https://api.your-domain.com/mcp \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | jq '.result.tools[].name'
```
