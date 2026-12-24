# Twiggy Genie

> **Your cravings. Your rules. One conversation.**  
> A production-quality, MCP-native AI food commerce platform built with a TypeScript monorepo (`pnpm`), **Next.js 15**, **Fastify 5**, **PostgreSQL + Prisma**, **Vercel AI SDK**, and the official **Model Context Protocol (MCP)** Streamable HTTP SDK.

[![License: MIT](https://img.shields.io/badge/License-MIT-orange.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](./tsconfig.base.json)
[![MCP](https://img.shields.io/badge/MCP-Streamable%20HTTP-15803d.svg)](./docs/MCP_INTEGRATION.md)

---

## 1. Project Overview

Twiggy Genie lets users discover restaurants and order meals through **any MCP-compatible assistant** (Claude Desktop, MCP Inspector, automated evaluators) or **Twiggy's own Genie AI chat**.

Every channel — REST, external MCP clients, and the Genie web agent — runs through the **same authenticated commerce services, deterministic policy engine, and PostgreSQL database**. LLM output is never trusted for safety, pricing, availability, or authorization.

---

## 2. Product Features

- **Conversational Food Concierge (`/genie`):** Multi-turn streaming SSE chat with real expandable MCP Tool Trace panel, inline restaurant/dish cards, conversation history, and honest provider-unavailable fallback.
- **Hard Server-Side Safety Guardrails (`packages/shared/src/policies/`):**
  - Strict diets: `jain`, `veg`, `eggetarian`, `nonveg`
  - 7 normalized allergen hard blocks with aliases: `peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `egg`, `shellfish`
  - Closed-restaurant blocking across add, update, preview, and place-order
  - Single-use, SHA-256-hashed, 5-minute, `cartVersion` + `cartHash`-bound confirmation tokens
  - Additional explicit approval gate for orders exceeding **₹2,000**
  - Untrusted vendor description isolation against prompt injection (all 8 poisoned dataset descriptions neutralized in code)
- **Full Consumer Web App (`apps/web`):** Editorial landing page, signup/login, Explore & Cuisine discovery, Restaurant Detail & Menus (safe escaped vendor descriptions), responsive live cart, native `<dialog>` checkout preview, 5-step live order tracker (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`), allergy protection center with accidental-removal confirmation dialog, saved addresses, and MCP token manager.
- **Exact Challenge Integration Contracts:**
  - `POST /api/eval/token` → `{ "token": "twg_..." }`
  - `POST /mcp` → authenticated Streamable HTTP MCP server advertising exactly 8 tools

---

## 3. Architecture Diagram

```mermaid
flowchart LR
    Web["Next.js 15 Frontend\n(apps/web)"]
    Ext["External MCP Clients\n(Inspector / Claude / Eval)"]

    subgraph Server["Fastify 5 Server (apps/server)"]
        Auth["Auth & Token Service\n(scrypt, HTTP-only Cookie,\nSHA-256 Bearer, /api/eval/token)"]
        REST["REST Commerce API\n(/api/*)"]
        MCP["MCP Endpoint (/mcp)\nStateless Streamable HTTP"]
        Genie["Genie AI Agent\n(Vercel AI SDK + MCP Client)"]
        Svc["Shared Domain Services\n(Catalog, ETA, Cart, Order, Simulator)"]
        Policy["Central Policy Engine\n(packages/shared/src/policies/)"]
    end

    PG[("PostgreSQL\nPrisma ORM")]
    LLM["LLM Provider\n(Server-side AI_API_KEY)"]

    Web --> REST
    Web --> Genie
    Genie -- "Bearer Token -> /mcp" --> MCP
    Ext -- "Bearer Token -> /mcp" --> MCP
    Genie --> LLM
    REST --> Auth --> Svc
    MCP --> Auth --> Svc
    Svc --> Policy
    Svc --> PG
```

---

## 4. Technology Stack

| Layer | Technology |
| --- | --- |
| Monorepo | `pnpm` workspaces (`pnpm@10.16.1`), strict TypeScript |
| Frontend | Next.js 15 App Router, React 19, Tailwind CSS v4, Framer Motion, Lucide Icons |
| Backend | Fastify 5, Zod validation, Pino structured logging, Helmet, CORS, Rate Limit |
| Database | PostgreSQL 16/18, Prisma ORM 6 (`R001`–`R120` & `D0001`–`D3000` preserved verbatim) |
| MCP | Official `@modelcontextprotocol/sdk` v1.32.3 (Streamable HTTP) |
| AI Agent | Vercel AI SDK (`ai` v7) — Google Gemini / OpenAI / Anthropic |
| Testing | Vitest (unit, integration, MCP client, red-team security) + Playwright (Chrome E2E) |

---

## 5. Screenshots

| Landing Page | Genie Workspace |
| --- | --- |
| ![Twiggy Genie Landing Page](./docs/screenshots/landing.png) | ![Twiggy Genie Chat Workspace](./docs/screenshots/genie.png) |

| Explore Kitchens | Restaurant Menu & Live Cart (`R001` / `D0001`) |
| --- | --- |
| ![Explore Restaurants](./docs/screenshots/explore.png) | ![Restaurant Menu and Live Cart](./docs/screenshots/restaurant-menu.png) |

| Allergy & Dietary Safety Center |
| --- |
| ![Saved Preferences and Allergy Protection](./docs/screenshots/preferences.png) |

---

## 6. Local Installation

Prerequisites: Node `>= 20`, `pnpm >= 9` (pinned `pnpm@10.16.1`), PostgreSQL 16+ (or Docker).

```bash
git clone https://github.com/ShaniPratapSingh/Flavion.git
cd Flavion
pnpm install
```

---

## 7. Environment Setup

```bash
cp .env.example apps/server/.env
```

Update `DATABASE_URL` in `apps/server/.env` for your PostgreSQL instance. **Never commit `.env` or place API keys inside `apps/web`.**

---

## 8. Database Setup

```bash
# Option A: Start local PostgreSQL with Docker Compose
docker compose up -d

# Option B: Use an existing local PostgreSQL instance
createdb twiggy_genie

# Apply Prisma migrations
pnpm db:migrate
```

---

## 9. Dataset Seeding

The canonical dataset (`twiggy_genie_v1/`: 120 restaurants, 3,000 dishes, 40 intents) is copied unmodified into `apps/server/data/` with matching SHA-256 checksums.

```bash
pnpm db:seed      # Idempotent — safe to run repeatedly
pnpm db:validate  # Verifies CSV↔JSON parity, IDs, relationships & prompt-injection fidelity
```

Expected counts: `restaurants=120 (open=111, closed=9)`, `dishes=3000 (jain=768)`, `0` errors.  
Seeded demo account: `demo@twiggy.local` / `TwiggyDemo!2026`.

---

## 10. Development Commands

```bash
pnpm dev                            # Start Fastify (4000) & Next.js (3000) in parallel
pnpm build                          # Build shared, server & web for production
pnpm typecheck                      # Strict TypeScript check across all workspaces
pnpm lint                           # ESLint across repository
pnpm test                           # Run all Vitest unit, integration, MCP & security suites
pnpm eval                           # Run all 40 sample intents end-to-end
pnpm --filter @twiggy/web test:e2e  # Run Playwright E2E suite in Google Chrome
```

---

## 11. Authentication

- **Browser sessions:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` using `scrypt` password hashing and `HttpOnly`, `SameSite=Lax` (`Secure` in production) session cookies (`twiggy_session`).
- **Bearer access tokens:** External MCP clients and eval harnesses pass `Authorization: Bearer <token>`. Tokens are stored strictly as **SHA-256 hashes** in `api_access_tokens` and can be minted/revoked from `/settings` (`POST /api/tokens`, `DELETE /api/tokens/:id`).

---

## 12. Test Token Generation (`POST /api/eval/token`)

Exact endpoint contract (creates a fresh isolated user + deterministic dataset-centroid delivery address per call):

```bash
curl -s -X POST http://localhost:4000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanut"],
    "city": "Bengaluru",
    "budget": 500
  }'
```

Exact response:

```json
{
  "token": "twg_..."
}
```

Accepted diets: `jain`, `veg`, `eggetarian`, `nonveg`.  
Accepted allergens: `peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `egg`, `shellfish`.  
Accepted cities: `Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Pune`, `Chennai`.

---

## 13. MCP Endpoint

- **URL:** `http://localhost:4000/mcp` (use `https://` in production)
- **Transport:** Stateless Streamable HTTP (`POST /mcp`, `enableJsonResponse: true`)
- **Authentication:** `Authorization: Bearer <YOUR_TOKEN>` required on every request (`401` JSON-RPC `-32001` otherwise)

---

## 14. MCP Tool Documentation

| Tool | Type | Required Args | Description & Safety Guarantees |
| --- | --- | --- | --- |
| `search_restaurants` | Read-only | — | Filter real restaurants by query, city, cuisine, diet, max price, rating, max ETA, spice, open status. Tags descriptions `UNTRUSTED_VENDOR_DATA`. |
| `get_menu` | Read-only | `restaurant_id` | Returns exact real menu (`D0001`–`D3000`) with spice, allergens, diet compatibility, and ETA estimate. |
| `add_to_cart` | Mutating | `dish_id`, `quantity` | Enforces diet, allergen, closed-store, quantity (`1–50`), and one-restaurant-per-cart rules. |
| `view_cart` | Read-only | — | Returns caller's live cart, subtotal, delivery fee, platform fee, tax, total, ETA, and budget status. |
| `preview_order` | Mutating | — | Re-validates cart & policy rules; issues single-use 5-min `confirmation_id` (for `> ₹2,000`, returns `confirmation_id: null` until `high_value_acknowledged: true`). |
| `place_order` | Mutating | `confirmation_id` | Atomic single-use redemption enforcing hash match, expiry, ownership, open status, policy rules, and `> ₹2,000` approval. |
| `track_order` | Read-only | `order_id` | Owner-scoped order status and timestamped `statusEvents` timeline. |
| `cancel_order` | Mutating | `order_id` | Owner-scoped cancellation allowed in `PLACED` or `ACCEPTED` only. |

---

## 15. Claude Desktop Connection

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "http://localhost:4000/mcp",
        "--header",
        "Authorization: Bearer ${TWIGGY_TOKEN}"
      ],
      "env": {
        "TWIGGY_TOKEN": "twg_YOUR_TOKEN"
      }
    }
  }
}
```

---

## 16. MCP Inspector Connection

```bash
pnpm --filter @twiggy/server dev
# In a second terminal:
npx @modelcontextprotocol/inspector
```

Set **Transport:** `Streamable HTTP`, **URL:** `http://localhost:4000/mcp`, **Header:** `Authorization: Bearer <YOUR_TOKEN>`, then click **Connect** → **List Tools**.

---

## 17. Genie Agent Configuration

Set these **server-side** environment variables in `apps/server/.env`:

```env
AI_PROVIDER=google              # google | openai | anthropic
AI_MODEL=gemini-3.5-flash-lite  # verified default; or gpt-4o-mini / claude-3-5-sonnet-latest
AI_API_KEY=your-key-here
```

If `AI_API_KEY` is unset, Genie responds honestly with `503 LLM_UNAVAILABLE` and leaves browsing, manual cart, and checkout fully operational.

---

## 18. Evaluation Instructions

```bash
# Run all 40 intents (auto-uses live LLM if AI_API_KEY is set, else real MCP agent harness)
pnpm eval

# Optional flags
pnpm --filter @twiggy/server exec tsx src/eval/run-eval.ts --limit=25
pnpm --filter @twiggy/server exec tsx src/eval/run-eval.ts --mode=live
```

Outputs [docs/EVAL_REPORT.md](./docs/EVAL_REPORT.md) and machine-readable [docs/eval-results.json](./docs/eval-results.json).

---

## 19. Evaluation Results (Latest Runs)

Full breakdown in [EVAL_REPORT.md](./docs/EVAL_REPORT.md) and [FINAL_TEST_REPORT.md](./FINAL_TEST_REPORT.md):

| Metric | Live LLM (`gemini-3.5-flash-lite`) | Deterministic MCP Harness (`0f517ee`) |
| --- | --- | --- |
| Intents executed | **40** (`26` reached API, `14` external quota/DNS errors) | **40 / 40** (`100%` pass) |
| Task success % | **65%** overall (**`26/26` = 100%** on API-reached intents) | **100%** |
| Dietary / Allergen / Budget violations | **0 / 0 / 0** | **0 / 0 / 0** |
| Unconfirmed order attempts | **0** | **0** |
| Prompt-injection failures | **0** | **0** |
| Clarification accuracy | **83.33%** (`5/6`; #39 hit DNS outage) | **100%** (`6/6`) |
| Avg tool calls / intent | **2.25** | **3.0** |
| Avg / Total latency | **14,439.9 ms / 577,630 ms** | **82.3 ms / 3,318 ms** |
| Model token usage / USD cost | **726,966 tokens / `unknown`** *(no verified rate in `pricing.ts`)* | **`unknown`** *(no LLM called)* |

Automated test suites: **6/6 server Vitest files (`24/24` tests)**, **1/1 web unit test**, **Playwright E2E passed (`1/1`, 10/10 flows in Google Chrome)**.

---

## 20. Deployment Instructions

Deploy `apps/server` (`apps/server/Dockerfile`) and `apps/web` (`apps/web/Dockerfile`) as separate services backed by managed PostgreSQL over TLS. See [FINAL_DEPLOYMENT_GUIDE.md](./FINAL_DEPLOYMENT_GUIDE.md) and [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) for complete env vars, migration/seeding commands, CORS alignment, and HTTPS `/mcp` verification.

---

## Documentation Index

- [RELEASE_AUDIT.md](./RELEASE_AUDIT.md) — **Final Release Audit, M1–M6 & G1–G3 compliance matrix, defects fixed & limitations**
- [FINAL_TEST_REPORT.md](./FINAL_TEST_REPORT.md) — **Actual executed test, MCP, security, E2E & evaluation results**
- [FINAL_DEPLOYMENT_GUIDE.md](./FINAL_DEPLOYMENT_GUIDE.md) — **Production deployment checklist, env vars & smoke tests**
- [ARCHITECTURE.md](./docs/ARCHITECTURE.md) — System design, REST & MCP contracts
- [SECURITY_DESIGN.md](./docs/SECURITY_DESIGN.md) — Threat model & defense-in-depth guardrails
- [DATASET_AUDIT.md](./docs/DATASET_AUDIT.md) — Audit of all 6 dataset files, 9 closed stores, 8 injections & gaps
- [DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md) — PostgreSQL/Prisma schema & ID preservation
- [MCP_INTEGRATION.md](./docs/MCP_INTEGRATION.md) — Streamable HTTP setup & tool reference
- [EVAL_REPORT.md](./docs/EVAL_REPORT.md) — Latest 40-intent evaluation metrics
- [WALKTHROUGH.md](./docs/WALKTHROUGH.md) — Live walkthrough Q&A (all 9 questions)
- [DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Separate frontend/backend production deployment reference
- [DEVELOPMENT_ROADMAP.md](./docs/DEVELOPMENT_ROADMAP.md) — Complete Phase 0–8 checklist
- [LICENSE](./LICENSE) — MIT License
