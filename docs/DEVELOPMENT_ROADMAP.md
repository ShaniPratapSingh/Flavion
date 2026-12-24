# Twiggy Genie — Development Roadmap & Phase Checklist

> **Phase:** 0 (Blueprint Complete — awaiting Phase 1 prompt)  
> **Workflow:** Execute strictly one phase at a time; run tests, TypeScript checks, update docs, report results, and pause for the next phase prompt.

---

## Phase Overview

```mermaid
flowchart LR
    P0["Phase 0\nDiscovery &\nBlueprint"] --> P1["Phase 1\nMonorepo, DB\n& Seed"]
    P1 --> P2["Phase 2\nAuth, Profiles &\nCommerce API"]
    P2 --> P3["Phase 3\nGuardrails &\nOrder Lifecycle"]
    P3 --> P4["Phase 4\nAuthenticated\nMCP Server (/mcp)"]
    P4 --> P5["Phase 5\nGenie AI Agent\nvia MCP Client"]
    P5 --> P6["Phase 6\nPremium Next.js\nFrontend"]
    P6 --> P7["Phase 7\nEval Suite, Security\nTests & Polish"]
```

---

## Detailed Phase-by-Phase Checklist

### Phase 0 — Project Discovery & Technical Blueprint *(Complete)*
- [x] Inspect workspace, installed tools, and PostgreSQL availability.
- [x] Audit all 6 dataset files (`restaurants.json/csv`, `dishes.json/csv`, `intents.json`, `README.md`) without modifying them.
- [x] Document CSV↔JSON parity, closed restaurants (9), prompt injections (8), Spice House 7 mismatch, city–cuisine gaps, and `spice_level: 0`.
- [x] Produce [DATASET_AUDIT.md](./DATASET_AUDIT.md), [ARCHITECTURE.md](./ARCHITECTURE.md), [SECURITY_DESIGN.md](./SECURITY_DESIGN.md), and [DEVELOPMENT_ROADMAP.md](./DEVELOPMENT_ROADMAP.md).

### Phase 1 — Monorepo Scaffold, Database Schema & Dataset Seeding *(Complete)*
- [x] Initialize `pnpm` workspaces (`packages/shared`, `apps/server`, `apps/web`) and strict `tsconfig.base.json`.
- [x] Create `.env.example`, ESLint/Prettier configs, and `docker-compose.yml` for local PostgreSQL.
- [x] Copy immutable dataset files to `apps/server/data/` (keeping `twiggy_genie_v1/` untouched and verifying SHA-256 checksums).
- [x] Author `@twiggy/shared` constants, types, error codes, and Zod schemas (supporting `spice_level` `0`–`5`, `price_band` `1`–`4`, 7 allergens, `HIGH_VALUE_ORDER_THRESHOLD_INR = 2000`).
- [x] Author `apps/server/prisma/schema.prisma` for all 15 planned models with unique constraints, cascades, and composite indexes.
- [x] Run initial Prisma migration (`20261223194514_init`) against local PostgreSQL (`twiggy_genie`).
- [x] Build idempotent `prisma/seed.ts` loading all 120 restaurants (`R001`–`R120`), 3,000 dishes (`D0001`–`D3000`), and seeded demo user with saved address/profile; verified double-seed produces identical counts.
- [x] Verify exact record counts, ID preservation, `R001`/`D0001` relationships, CSV↔JSON parity, and prompt-injection text fidelity via `pnpm db:validate` and Vitest.
- [x] Pass `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build`.
- [x] Document schema in [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md).

### Phase 2 — Auth, Token Lifecycle, User Profiles & Core Commerce API *(Complete)*
- [x] Implement password hashing (`scrypt` + `timingSafeEqual`), HTTP-only cookie sessions (`twiggy_session`), and SHA-256 `APIAccessToken` mint/verify/revoke.
- [x] Implement **`POST /api/eval/token`** (exact path) returning exactly `{ token }` and provisioning a fresh isolated user + deterministic dataset-derived city-center address on every request.
- [x] Implement `/api/auth/*`, `/api/tokens/*`, `/api/profile` (incl. `eggetarian`, `phone`, multiple allergens, budget), and `/api/addresses/*`.
- [x] Implement catalog endpoints (`/api/restaurants`, `/api/restaurants/:id`, `/api/restaurants/:id/menu`, `/api/dishes/search`) with full filter support and untrusted-data envelope.
- [x] Implement deterministic Haversine ETA calculator (`prepMinutes + travelMinutes + pickupBufferMinutes`) with configurable road-distance factor, speed, and pickup buffer.
- [x] Implement owner-scoped Cart API (`/api/cart/*`) enforcing one-restaurant-per-cart, closed-store block, diet/allergen violations, quantity bounds, and server-side totals.
- [x] Implement unified error envelope, Pino log redaction, Helmet, CORS, cookies, and rate limiting.
- [x] Write and pass Phase 2 integration tests (`commerce-api.test.ts` — auth, eval tokens, bearer revocation, search filters, `R001` menu, ETA determinism, cross-user cart isolation, `Chicken Kathi Roll` egg allergen, closed-store block, invalid IDs).

### Phase 3 — Guardrail Engine, Cart Management, Order Confirmation & Simulator *(Complete)*
- [x] Implement reusable central policy engine in `packages/shared/src/policies/` (`veg`, `jain`, `eggetarian`, `nonveg`, allergen normalization with aliases, closed-store check, ₹2,000 high-value flag, transparent pricing incl. `platformFee`, order transition guards).
- [x] Re-run policy checks on `add_to_cart`, `update_cart_item`, `preview_order`, and inside `place_order` transaction (prevents stale cart items slipping through after profile changes).
- [x] Implement `OrderService` + REST routes (`/api/orders/preview`, `/api/orders/acknowledge-high-value`, `/api/orders`, `/api/orders/:id`, `/api/orders/:id/cancel`, `/api/orders/:id/advance`) with SHA-256-hashed single-use `OrderConfirmation` tokens (5-min TTL), `cartVersion` + `cartHash` integrity, atomic redemption preventing concurrent replay, and explicit >₹2,000 approval gate.
- [x] Implement `OrderSimulator` (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) with configurable timing and deterministic test advancement, rejecting invalid transitions and post-delivery cancellation.
- [x] Write and pass all 12+ Phase 3 safety tests (`order-engine.test.ts` — `14/14` server tests total passing).

### Phase 4 — Authenticated MCP Server (`/mcp`) *(Complete)*
- [x] Mount official `@modelcontextprotocol/sdk` (`v1.32.3`) stateless Streamable HTTP transport at exact path **`/mcp`**.
- [x] Enforce mandatory `Authorization: Bearer <token>` authentication (`401` JSON-RPC error on missing/invalid/revoked/expired token) before MCP dispatch.
- [x] Register **exact 8 required MCP tools** delegating directly to real PostgreSQL domain services (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) with structured JSON outputs and Zod schemas.
- [x] Enforce high-value `> ₹2,000` preview gate returning `confirmation_id: null` until explicitly called with `high_value_acknowledged: true`.
- [x] Persist sanitized `ToolExecutionLog` entries (`channel = 'MCP'`, secrets/confirmation IDs redacted).
- [x] Wrap untrusted restaurant descriptions with `UNTRUSTED_VENDOR_DATA` metadata.
- [x] Write and pass real official MCP SDK client tests (`mcp-server.test.ts` — `16/16` server tests total passing) and document setup in [MCP_INTEGRATION.md](./MCP_INTEGRATION.md).

### Phase 5 — Genie AI Agent (Connected via Real MCP Client) *(Complete)*
- [x] Integrate provider-independent Vercel AI SDK (`ai` v7) supporting `google`/`gemini`, `openai`, and `anthropic` via server-side `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`.
- [x] Build `GenieMcpBridge` (`apps/server/src/agent/mcp-client.ts`) discovering all 8 tools dynamically from the real authenticated Streamable HTTP `/mcp` endpoint (zero direct commerce-service bypasses).
- [x] Build strict Genie system prompt (`prompt.ts`) enforcing untrusted-data isolation, clarification policy, recommendation ranking, dataset honesty, and compulsory preview-before-order + `> ₹2,000` high-value approval flow.
- [x] Persist multi-turn DB-backed `Conversation` & `ConversationMessage` history with derived memory (`selectedRestaurant`, `selectedDish`, `pendingPreview`, `lastOrderId`) and deterministic `isExplicitOrderConfirmation` / `isExplicitHighValueApproval` guards.
- [x] Implement SSE streaming & JSON response on `POST /api/conversations/:id/messages` exposing real `tool_start`, `tool_result` (redacted), `text_delta`, `done`, and `error` events, plus `GET /api/audit/tools`.
- [x] Implement honest `503 LLM_UNAVAILABLE` fallback when provider is missing/unreachable (no fabricated AI orders or tool traces).
- [x] Write and pass Phase 5 tests (`genie-agent.test.ts`).

### Phase 6 — Premium Next.js Consumer Frontend (`apps/web`) *(Complete)*
- [x] Establish Twiggy Genie design system (warm ivory `#FBF8F3`, charcoal `#1B1917`, tangerine-coral `#F25C2A`, Fraunces + Plus Jakarta Sans, emerald safety badges, native `<dialog>`, `<MotionConfig reducedMotion="user">`).
- [x] Configure same-origin `/api/*` rewrite proxy in `next.config.ts` so HTTP-only cookies work seamlessly across localhost ports.
- [x] Build editorial Landing Page (`/`) with hero composer, cuisines, live DB featured restaurants, how-it-works, safety section, and MCP showcase.
- [x] Build Auth pages (`/login` with one-click demo fill, `/signup` with diet/allergens/budget).
- [x] Build responsive 3-column App Shell (left sidebar, centre workspace, right live cart panel + mobile slide-over nav & collapsible cart drawer).
- [x] Build **Genie Workspace** (`/genie`) with DB-backed conversations, SSE streaming, real MCP Tool Trace panel, inline restaurant/dish cards, and honest `503 LLM_UNAVAILABLE` fallback.
- [x] Build Explore (`/explore`, `/restaurants`), Restaurant Detail & Menu (`/restaurants/[id]`), Checkout Preview Modal (`<dialog>` with >₹2,000 checkbox), Orders & Live 5-Step Tracker (`/orders`, `/orders/[id]`), Dietary/Allergy Preferences (`/preferences` with accidental-removal confirmation dialog), Profile & Addresses (`/profile`), and MCP Settings & Audit Log (`/settings`).
- [x] Verify all 10 end-to-end journeys with real Playwright + Google Chrome (`apps/web/tests/e2e/app.spec.ts` — passed in 8.8s).

### Phase 7 — Evaluation Engine, Red-Team Security & Final Polish *(Complete)*
- [x] Build reproducible 40-intent evaluation runner (`apps/server/src/eval/run-eval.ts`) calling real `POST /api/eval/token` → Streamable HTTP `/mcp` → `connectGenieMcpBridge` → PostgreSQL, with real provider token tracking & documented pricing config (`pricing.ts`).
- [x] Run `pnpm eval` across all 40 intents and generate [EVAL_REPORT.md](./EVAL_REPORT.md) + machine-readable [eval-results.json](./eval-results.json).
- [x] Catch and fix real rate-limit bug (`429` under burst eval traffic from one IP) by keying `@fastify/rate-limit` per bearer token in `app.ts`.
- [x] Write and pass full red-team security suite (`security-redteam.test.ts` — all 7 allergens via REST + MCP, dietary attacks, all 8 prompt-injected dataset descriptions, all 9 MCP attacks including expired bearer token).
- [x] Restore complete project [README.md](../README.md) with setup, architecture, MCP, and eval instructions.
- [x] Pass `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm eval`, `pnpm build`, and Playwright E2E.

### Phase 8 — Release Engineering & Final Challenge Preparation *(Complete)*
- [x] Full repository hygiene & secret scan (zero hardcoded secrets, zero frontend API keys, zero dead placeholders).
- [x] Added [LICENSE](../LICENSE) (MIT), production Dockerfiles (`apps/server/Dockerfile`, `apps/web/Dockerfile`), and [DEPLOYMENT.md](./DEPLOYMENT.md).
- [x] Captured real UI screenshots into `docs/screenshots/` via Playwright + Google Chrome.
- [x] Completed exceptional [README.md](../README.md) (all 20 sections) and [WALKTHROUGH.md](./WALKTHROUGH.md) (all 9 Q&As citing real `429` eval finding & per-token rate-limit fix).
- [x] Final release verification across `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm eval`, and `pnpm build`.

---

## Key Open Decisions to Confirm Before Phase 1
1. **Package manager:** `npm` workspaces (recommended — `npm 11.5.1` works immediately without Corepack hangs observed on `pnpm`).
2. **LLM provider for Genie agent (Phase 5):** Which provider API key will be configured in `apps/server/.env` (e.g., Gemini API / OpenAI / Anthropic)?
3. **Database name:** Local PostgreSQL database name (e.g., `twiggy_genie`) for `.env` and migrations.
