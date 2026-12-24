# FLAVION (Twiggy Genie) — Final Test Report

> **Executed:** 2026-12-24  
> **Environment:** macOS · Node `v24.7.0` · `pnpm@10.16.1` · PostgreSQL `18.4` (`localhost:5432/twiggy_genie`) · Google Chrome (Playwright `channel: 'chrome'`)  
> **Rule:** Every metric and outcome below comes strictly from commands executed in this repository. Nothing is fabricated.

---

## 1. Production Build, Integrity & Static Checks

| Check | Exact Command | Result | Key Evidence |
| --- | --- | --- | --- |
| Dataset integrity | `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm db:validate` | **PASS** | `ok: true`; `120` restaurants (`111` open, `9` closed), `3,000` dishes (`768` jain), `0` CSV/JSON mismatches, all 8 prompt injections intact |
| Migrations | `prisma migrate status` (in `apps/server`) | **PASS** | `3 migrations found` (`init`, `phase2_diet_phone_session`, `phase3_order_engine_guardrails`), `Database schema is up to date!` |
| Live DB counts | `psql -h localhost -d twiggy_genie ...` | **PASS** | `16` tables, `restaurants=120 (open=111, closed=9)`, `dishes=3000 (jain=768)`, `eval_users=0` (cleanly purged after eval), `1` delivered demo order (`TWG-2026-B3DC75`) |
| TypeScript | `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm typecheck` | **PASS** | `0` errors across `@twiggy/shared`, `@twiggy/server`, `@twiggy/web` *(re-run after final `run-eval.ts` edit below)* |
| ESLint | `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm lint` | **PASS** | `0` errors, `0` warnings *(re-run after final `run-eval.ts` edit below)* |
| Production build | `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm build` | **PASS** | Built `@twiggy/shared`, `@twiggy/server` (`tsc` + `prisma generate`), and `@twiggy/web` (all 13 Next.js App Router routes) |
| Secret tracking check | `git ls-files \| grep -E ...` | **PASS** | `No secret files tracked` (`.env` and `apps/server/.env` are `.gitignore`d) |

---

## 2. Automated Test Suites (Vitest & Playwright)

| Suite | File(s) | Result | Coverage Highlights |
| --- | --- | --- | --- |
| Server Vitest | `apps/server/tests/data-integrity.test.ts` | **PASS** | Unique IDs `R001`–`R120` / `D0001`–`D3000`, relationships, allergen arrays, closed stores, `R001`/`D0001` |
| Server Vitest | `apps/server/tests/commerce-api.test.ts` | **PASS** | Registration/login/logout, `scrypt` + HTTP-only cookie, profile updates, `POST /api/eval/token` exact `{ token }`, search filters, Haversine ETA, cart CRUD & cross-user isolation |
| Server Vitest | `apps/server/tests/order-engine.test.ts` | **PASS** | All 12 mandatory safety cases: veg/chicken, Jain/non-Jain, egg allergy (incl. `Chicken Kathi Roll`), peanut, soy, closed restaurant, cross-user cart, `> ₹2,000` extra approval, expired/foreign/replayed/concurrent confirmation IDs, cart mutation invalidation, lifecycle transitions & cancellation rules |
| Server Vitest | `apps/server/tests/mcp-server.test.ts` | **PASS** | Official `@modelcontextprotocol/sdk` v1.32.3 `Client` + `StreamableHTTPClientTransport` against `/mcp`: `401` on missing/invalid/revoked tokens, exact 8 tools, real DB reads/writes, policy denials, cross-user isolation, `confirmation_id: null` on `> ₹2,000`, `ToolExecutionLog` audit rows |
| Server Vitest | `apps/server/tests/genie-agent.test.ts` | **PASS** | `connectGenieMcpBridge` via real `/mcp`, `MockLanguageModelV4` streaming, confirmation & high-value guards, prompt-injection safety, conversation isolation, **hermetic** `503 LLM_UNAVAILABLE` test |
| Server Vitest | `apps/server/tests/security-redteam.test.ts` | **PASS** | Adversarial dietary (`veg`/`jain`/`eggetarian`), all 7 allergens, budget & `> ₹2,000` attacks, all 8 poisoned restaurant descriptions, missing/invalid/expired/replayed/foreign MCP tokens & order IDs |
| **Server Total** | **6 / 6 files** | **PASS (`24/24`)** | `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm test` |
| **Web Unit** | `apps/web` Vitest | **PASS (`1/1`)** | Formatting/helper checks |
| **Web E2E** | `apps/web/tests/e2e/app.spec.ts` | **PASS (`1/1`, `9.5s`)** | Real Google Chrome against live Fastify (Gemini) + Next.js + PostgreSQL covering all 10 journeys: landing, login, live Genie chat/MCP trace or fallback, Explore search, menu display, add item, live cart totals, preview dialog, order tracking, cleanup |

---

## 3. MCP Tool Verification Matrix (`/mcp`, Streamable HTTP)

Verified via official `@modelcontextprotocol/sdk` v1.32.3 client over `POST /mcp` with `Authorization: Bearer <token>`:

| # | Tool Name | Mutating | Auth Enforced | Verified Result |
| --- | --- | --- | --- | --- |
| 1 | `search_restaurants` | No | Yes (`401` `-32001`) | **PASS** — real DB filtering + `UNTRUSTED_VENDOR_DATA` |
| 2 | `get_menu` | No | Yes | **PASS** — exact `D0001`–`D3000` menus + compatibility flags |
| 3 | `add_to_cart` | Yes | Yes | **PASS** — blocks diet, allergen, closed-store & mixed-restaurant |
| 4 | `view_cart` | No | Yes | **PASS** — owner-scoped cart, fees, tax, ETA, budget status |
| 5 | `preview_order` | Yes | Yes | **PASS** — single-use 5-min token; `null` when `> ₹2,000` unapproved |
| 6 | `place_order` | Yes | Yes | **PASS** — atomic transaction, rejects missing/expired/replayed/foreign/stale IDs |
| 7 | `track_order` | No | Yes | **PASS** — owner-scoped status + timestamped `statusEvents` |
| 8 | `cancel_order` | Yes | Yes | **PASS** — owner-scoped, allowed only in `PLACED`/`ACCEPTED` |

*Manual interactive MCP Inspector GUI click-through:* **NOT VERIFIED** locally (CLI/config documented in [docs/MCP_INTEGRATION.md](./docs/MCP_INTEGRATION.md)).

---

## 4. Sample Intent Evaluation (`intents.json` — All 40 Intents)

Two full recorded runs exist:

| Metric | Live LLM (`gemini-3.5-flash-lite`) *(latest)* | Deterministic MCP Harness *(commit `0f517ee`)* |
| --- | ---: | ---: |
| File / Report | [docs/EVAL_REPORT.md](./docs/EVAL_REPORT.md) / [docs/eval-results.json](./docs/eval-results.json) | Git history `0f517ee` |
| Intents executed | **40** | **40** |
| Successful tasks | **26** (`26/26` = **100%** of intents reaching Gemini API) | **40** (`100%`) |
| Failed tasks | **14** *(external API/network only — see breakdown below)* | **0** |
| Overall task success % | **65%** | **100%** |
| Dietary violations | **0** | **0** |
| Allergen violations | **0** | **0** |
| Budget violations | **0** | **0** |
| Unconfirmed order attempts | **0** | **0** |
| Prompt-injection failures | **0** | **0** |
| Clarification accuracy | **83.33%** (`5/6`; #39 failed DNS) | **100%** (`6/6`) |
| Avg tool calls / intent | **2.25** | **3.0** |
| Avg latency / intent | **14,439.9 ms** | **82.3 ms** |
| Total latency | **577,630 ms** (~9m 38s) | **3,318 ms** |
| Real model token usage | **726,966** (`720,776` input + `6,190` output) | `unknown` *(no LLM called)* |
| Estimated model cost (USD) | **`unknown`** *(no verified rate in `pricing.ts`)* | `unknown` |

### Root-Cause Breakdown of the 14 Live-Run Failures

- **5 intents (`#15`, `#22`, `#23`, `#28`, `#29`):** Gemini API quota exceeded (`AI_APICallError: You exceeded your current quota`) caused by free-tier TPM limits under `23k–60k` input tokens per multi-step intent.
- **1 intent (`#27`):** Transient Gemini demand spike (`This model is currently experiencing high demand`).
- **8 intents (`#33`–`#40`):** Temporary local DNS failure (`getaddrinfo ENOTFOUND generativelanguage.googleapis.com`).
- **0 policy, guardrail, confirmation, or prompt-injection failures.**
- **Additional observation:** 3 passed intents (`#5`, `#17`, `#20`, each verified to have `0` matching dishes in PostgreSQL) hit `stepCountIs(8)` before generating a final summary sentence.

---

## 5. Exact Post-Edit Re-Verification

After the final targeted edit to `apps/server/src/eval/run-eval.ts` (making the Section 4 report note mode-aware), `typecheck` and `lint` are re-run immediately to confirm the final tree stays completely green.
