# FLAVION (Twiggy Genie) — Final Deployment Guide

> Deploy **FLAVION** as two independent services (**`apps/server`** and **`apps/web`**) backed by a managed **PostgreSQL 16+** database with TLS enabled.  
> **Security Rule:** Do **not** commit real `.env` files, paste secrets into frontend code, or invent placeholder production URLs. Replace `<...>` placeholders with your real provisioned service domains after deploying.

---

## 1. Prerequisites & Pre-Deployment Secret Rotation

Before provisioning production services:

1. **Rotate development credentials:** Any Gemini API key, OpenAI API key, or `JWT_SECRET` pasted into chat during development **must be rotated** before going live.
2. **LLM quota check:** Ensure your production `AI_API_KEY` belongs to a billing/tier with sufficient **tokens-per-minute (TPM)** headroom (multi-step `/mcp` tool traces consumed ~`23k–60k` input tokens per intent in live testing).
   - Verified Gemini model default: `gemini-3.5-flash-lite` (the older `gemini-2.5-flash` returned deprecated for new keys during local testing).
   - OpenAI (`gpt-4o-mini`) and Anthropic (`claude-3-5-sonnet-latest`) are supported via `AI_PROVIDER=openai` / `AI_PROVIDER=anthropic`.

---

## 2. Step 1 — Provision Managed PostgreSQL (TLS Required)

Provision PostgreSQL 16+ (e.g., Neon, Supabase, Railway PostgreSQL, or AWS RDS) and obtain your TLS connection string:

```text
DATABASE_URL="postgresql://<USER>:<PASSWORD>@<HOST>:5432/<DB_NAME>?sslmode=require"
```

Run migrations, idempotent dataset seed, and validation from your workstation or CI release step:

```bash
export DATABASE_URL="postgresql://<USER>:<PASSWORD>@<HOST>:5432/<DB_NAME>?sslmode=require"

COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm db:migrate
COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm db:seed
COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm db:validate
```

Confirm expected output: `restaurants=120 (open=111, closed=9)`, `dishes=3000 (jain=768)`, `ok: true`.

---

## 3. Step 2 — Deploy Backend (`apps/server`)

- **Dockerfile:** [apps/server/Dockerfile](./apps/server/Dockerfile) (multi-stage build running as non-root user `twiggy`, exposing port `4000`, built-in healthcheck on `/api/health`)
- **Recommended hosts:** Railway, Render, Fly.io, Google Cloud Run
- **Start command (if non-Docker):** `pnpm --filter @twiggy/shared build && pnpm --filter @twiggy/server build && pnpm --filter @twiggy/server start`

### Required & Optional Backend Environment Variables

| Variable | Required | Production Value / Notes |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` |
| `PORT` | Yes | `4000` (or platform-injected port) |
| `HOST` | Yes | `0.0.0.0` |
| `LOG_LEVEL` | No | `info` |
| `DATABASE_URL` | Yes | Managed PostgreSQL TLS URL (`?sslmode=require`) |
| `FRONTEND_ORIGIN` | Yes | Exact HTTPS origin of deployed `apps/web` (comma-separated if multiple) |
| `JWT_SECRET` | Yes | Fresh CSPRNG secret (`openssl rand -base64 32`) |
| `EVAL_MODE` | Yes | `true` for open challenge eval access to `POST /api/eval/token`, OR `false` to require `x-eval-key` |
| `EVAL_API_KEY` | If `EVAL_MODE=false` | Strong secret header required on `POST /api/eval/token` |
| `AI_PROVIDER` | Yes (for Genie) | `google` (`gemini`), `openai`, or `anthropic` |
| `AI_MODEL` | Yes (for Genie) | e.g. `gemini-3.5-flash-lite` |
| `AI_API_KEY` | Yes (for Genie) | Server-side provider API key (**never in `apps/web`**) |
| `MCP_SERVER_URL` | No | Override only if `/mcp` is hosted separately from `http://127.0.0.1:$PORT/mcp` |
| `ORDER_SIMULATOR_ENABLED` | No | `true` for live status progression (`false` to disable simulator) |
| `ORDER_SIMULATOR_STEP_MS` | No | `15000` (ms between status transitions) |

### Endpoints Exposed by Backend (Over HTTPS)

- **Health check:** `GET https://<BACKEND_DOMAIN>/api/health`
- **Challenge eval token endpoint:** `POST https://<BACKEND_DOMAIN>/api/eval/token` → returns `{ "token": "twg_..." }`
- **MCP Streamable HTTP endpoint:** `POST https://<BACKEND_DOMAIN>/mcp` (`Authorization: Bearer <token>`)

---

## 4. Step 3 — Deploy Frontend (`apps/web`)

- **Dockerfile:** [apps/web/Dockerfile](./apps/web/Dockerfile) (or deploy directly on Vercel with root directory `apps/web`)
- **Build args / runtime env vars (NO secrets, NO LLM keys, NO DB URL):**

| Variable | Required | Value |
| --- | --- | --- |
| `BACKEND_URL` | Yes | `https://<BACKEND_DOMAIN>` (used by `next.config.ts` server-side `/api/*` rewrite proxy) |
| `NEXT_PUBLIC_API_URL` | Fallback | `https://<BACKEND_DOMAIN>` |

Because `/api/*` is proxied same-origin via `apps/web/next.config.ts`, `HttpOnly`, `SameSite=Lax`, `Secure` session cookies work reliably across modern browsers without third-party cookie blocking.

---

## 5. Step 4 — Post-Deployment Smoke Test Checklist

Replace `<BACKEND_DOMAIN>` and `<FRONTEND_DOMAIN>` with your real deployed domains:

```bash
# 1. Verify backend health & dataset counts
curl -sf "https://<BACKEND_DOMAIN>/api/health" | jq .

# 2. Mint a fresh isolated eval token (exact contract)
TOKEN=$(curl -sf -X POST "https://<BACKEND_DOMAIN>/api/eval/token" \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}' | jq -r .token)
echo "token_prefix=${TOKEN:0:8}"

# 3. Verify unauthenticated /mcp rejects with HTTP 401
curl -s -o /dev/null -w "unauth_mcp_status=%{http_code}\n" -X POST "https://<BACKEND_DOMAIN>/mcp"

# 4. Verify authenticated /mcp lists all 8 required tools
curl -sf -X POST "https://<BACKEND_DOMAIN>/mcp" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | jq -r '.result.tools[].name'

# 5. Open frontend & verify signup/login, Explore, Genie chat & live cart
echo "Verify manually: https://<FRONTEND_DOMAIN>"
```

Expected tool list (exact 8 names): `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

---

## 6. Step 5 — Challenge Submission Checklist

- [ ] Development secrets rotated and fresh production secrets set in host dashboards
- [ ] `POST https://<BACKEND_DOMAIN>/api/eval/token` returns `{ "token": "twg_..." }`
- [ ] `POST https://<BACKEND_DOMAIN>/mcp` enforces `Authorization: Bearer` over HTTPS and advertises exact 8 tools
- [ ] `apps/server` seeded cleanly (`120` restaurants, `3,000` dishes) with `twiggy_genie_v1/` unmodified
- [ ] Optional: Interactive click-through check in `npx @modelcontextprotocol/inspector` against `https://<BACKEND_DOMAIN>/mcp`
- [ ] Demo credentials & live URLs shared safely with evaluators (never commit secrets to GitHub)
- [ ] Final audit docs committed: `RELEASE_AUDIT.md`, `FINAL_TEST_REPORT.md`, `FINAL_DEPLOYMENT_GUIDE.md`, `README.md`, `docs/*`
