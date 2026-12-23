# Twiggy Genie (Flavion)

AI-powered Indian food-commerce platform built with a TypeScript monorepo (`pnpm` workspaces), **Next.js 15**, **Fastify 5**, **PostgreSQL + Prisma**, **Vercel AI SDK**, and the official **Model Context Protocol (MCP)** Streamable HTTP SDK.

## Key Capabilities

- **MCP-native commerce server (`/mcp`):** Stateless Streamable HTTP endpoint authenticated via `Authorization: Bearer <token>`, exposing 8 tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`).
- **Exact evaluation token endpoint (`POST /api/eval/token`):** Provisions a fresh isolated user + deterministic dataset-centroid delivery address per call and returns `{ "token": "twg_..." }`.
- **Genie AI Agent:** Provider-independent Vercel AI SDK agent connecting exclusively to the real authenticated `/mcp` endpoint (zero service bypasses), with SSE streaming, live tool traces, conversation memory, and honest `503 LLM_UNAVAILABLE` fallback.
- **Hard Server-Side Safety Guardrails (`packages/shared/src/policies/`):**
  - Dietary rules: `veg`, `jain`, `eggetarian`, `nonveg`
  - Allergen hard blocking with alias normalization (`peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `egg`, `shellfish`)
  - Closed-restaurant blocking (9 closed stores in dataset)
  - Single-use, SHA-256-hashed, 5-minute, cart-hash-bound confirmation tokens (`preview_order` → `place_order`)
  - Extra explicit approval gate for orders exceeding `₹2,000`
  - Untrusted vendor description isolation (all 8 prompt-injected dataset descriptions preserved verbatim as data and neutralized in code)
- **Full Order Lifecycle & Simulator:** `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` (or `CANCELLED` in `PLACED`/`ACCEPTED`).
- **Premium Next.js Frontend (`apps/web`):** Editorial landing page, auth flows, responsive 3-column dashboard, streaming Genie chat with live Tool Trace panel, Explore & Restaurant Menu pages, native `<dialog>` checkout preview, live order tracker, allergy safety settings, and MCP token manager.

## Monorepo Structure

```text
apps/
  web/       # Next.js 15 App Router frontend + Playwright E2E
  server/    # Fastify 5 API, Prisma/PostgreSQL, /mcp server, Genie agent, eval runner
packages/
  shared/    # Shared constants, Zod schemas, DTO types, central policy engine
docs/        # Architecture, security, dataset audit, MCP guide, eval report
twiggy_genie_v1/  # Original immutable dataset (120 restaurants, 3,000 dishes, 40 intents)
```

## Quick Start

```bash
# 1. Install dependencies
pnpm install

# 2. Configure environment (copy .env.example to apps/server/.env)
cp .env.example apps/server/.env

# 3. Start PostgreSQL (or use your local PostgreSQL instance)
docker compose up -d

# 4. Run migrations, seed idempotently (R001–R120, D0001–D3000), and validate
pnpm db:migrate
pnpm db:seed
pnpm db:validate

# 5. Run backend (port 4000) and frontend (port 3000)
pnpm dev
```

Demo account seeded for convenience: `demo@twiggy.local` / `TwiggyDemo!2026`.

To enable live LLM responses in Genie, set server-side variables in `apps/server/.env`:
```env
AI_PROVIDER=google
AI_MODEL=gemini-2.5-flash
AI_API_KEY=your-key-here
```

## Scripts & Verification

```bash
pnpm typecheck                  # Strict TypeScript check across all workspaces
pnpm lint                       # ESLint across repo
pnpm test                       # Vitest unit, integration, MCP & red-team security suites
pnpm eval                       # Runs all 40 intents via POST /api/eval/token -> /mcp
pnpm --filter @twiggy/web test:e2e  # Playwright E2E in Chrome (requires running server + web)
pnpm build                      # Production build for shared, server, and web
```

## Documentation

- [DATASET_AUDIT.md](./docs/DATASET_AUDIT.md) — Read-only audit of all 6 supplied dataset files
- [ARCHITECTURE.md](./docs/ARCHITECTURE.md) — System architecture, API & MCP contracts
- [SECURITY_DESIGN.md](./docs/SECURITY_DESIGN.md) — Threat model & defense-in-depth guardrails
- [DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md) — PostgreSQL/Prisma schema & ID preservation
- [MCP_INTEGRATION.md](./docs/MCP_INTEGRATION.md) — MCP Inspector, Claude Desktop & eval setup
- [EVAL_REPORT.md](./docs/EVAL_REPORT.md) — Latest 40-intent evaluation results & metrics
- [DEVELOPMENT_ROADMAP.md](./docs/DEVELOPMENT_ROADMAP.md) — Completed Phase 0–7 checklist
