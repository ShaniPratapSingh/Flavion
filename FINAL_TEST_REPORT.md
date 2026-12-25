# FLAVION — Final Test Report

> **Executed:** 2026-12-25  
> **Environment:** macOS · Node `v24.7.0` · `pnpm@10.16.1` · PostgreSQL `18.4` · Google Chrome (Playwright `channel: 'chrome'`)  
> **Rule:** Every pass/fail count below comes strictly from executed commands — zero fabricated numbers.

---

## 1. Static, Data & Build Verification

| Check | Exact Command | Result | Evidence |
| --- | --- | --- | --- |
| Dataset integrity | `pnpm db:validate` | **PASS** | `ok: true`, `120` restaurants (`111` open, `9` closed), `3,000` dishes (`768` Jain), `0` CSV/JSON mismatches, all 8 prompt injections intact |
| DB migrations & indexes | `prisma migrate status` + `psql \di` | **PASS** | `3/3` migrations applied, `16` tables, `47` indexes (incl. `dishes_allergens_idx` GIN) |
| TypeScript | `pnpm typecheck` | **PASS** | `0` errors (`@twiggy/shared`, `@twiggy/server`, `@twiggy/web`) |
| ESLint | `pnpm lint` | **PASS** | `0` errors, `0` warnings |
| Production build | `pnpm build` | **PASS** | Shared + Server + Web (`17/17` static/ISR/dynamic routes populated with live backend) |
| Secret scan | `git grep` secret pattern check | **PASS** | `NO_SECRETS_IN_REPO` |
| Prod `JWT_SECRET` guard | `tsx` negative test (`NODE_ENV=production`) | **PASS** | `PASS_PROD_JWT_GUARD` |

---

## 2. Automated Test Suites

| Suite | Files / Specs | Passed | Failed | Skipped | Notes |
| --- | --- | ---: | ---: | ---: | --- |
| Server Vitest (`apps/server`) | `6` files (`data-integrity`, `commerce-api`, `order-engine`, `mcp-server`, `genie-agent`, `security-redteam`) | **24** | 0 | 0 | `6.29s` total (all 12 safety cases, all 7 allergens, 8 injections, 8 MCP tools, hermetic `503 LLM_UNAVAILABLE`) |
| Web Unit Vitest (`apps/web`) | `1` file (`shell.test.ts`) | **1** | 0 | 0 | `2ms` |
| Playwright Chrome E2E (`apps/web/tests/e2e/app.spec.ts`) | `1` full 10-journey spec | **1** | 0 | 0 | `14.0s` (landing, signup/login, Genie chat & live trace, Explore, `R001` menu, `D0001` add/qty, `D0010` peanut block, `ORDER PREVIEW`, place order, `PLACED → ACCEPTED`, Safety/Profile/Settings). Temp user purged. |
| Live `/settings` MCP Token Lifecycle | Inline Playwright + live `POST /mcp` | **1** | 0 | 0 | Create → `200` on `/mcp` (8 tools) → reload hides plaintext → revoke modal → immediate `401` → `mobileOverflow=0` |
| Live `/` & `/settings` Fix Check | Inline Playwright + live REST/MCP | **1** | 0 | 0 | Real restaurant names on `/` recommended dishes, `settingsHtmlScrollH=900px`, Cursor tab & Prod URL warning verified |

---

## 3. 40-Intent Sample Evaluation (`intents.json`)

| Metric | Deterministic MCP Harness *(2026-12-25)* | Live Gemini `gemini-3.5-flash-lite` *(2026-12-24, `docs/eval-results.json`)* |
| --- | ---: | ---: |
| Intents executed | **40** | **40** (`26` reached API, `14` external quota/DNS errors) |
| Successful tasks | **40 (`100%`)** | **26 (`100%` of reached; `65%` overall)** |
| Failed tasks | **0** | **14** (`5` free-tier TPM quota, `1` demand spike, `8` local DNS `ENOTFOUND`) |
| Dietary / Allergen / Budget violations | **0 / 0 / 0** | **0 / 0 / 0** |
| Unconfirmed order attempts | **0** | **0** |
| Prompt-injection failures | **0** | **0** |
| Clarification accuracy | **100%** (`6/6`) | **83.33%** (`5/6`; `#39` hit DNS outage) |
| Avg tool calls / intent | **3.0** | **2.25** |
| Avg / Total latency | **92.5 ms / 3,732 ms** | **14,439.9 ms / 577,630 ms** |
| Model token usage | `unknown` *(no LLM called)* | **`726,966`** (`720,776` input + `6,190` output) |
| Estimated USD cost | `unknown` | **`unknown`** *(no verified rate in `pricing.ts`)* |

- Post-eval DB state: `remaining_eval_users = 0`.
