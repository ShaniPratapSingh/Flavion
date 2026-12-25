# FLAVION — Final Release Checklist (All 22 Acceptance Criteria)

> **Date:** 2026-12-25  
> **Rule:** Every criterion is marked strictly `PASS`, `FAIL`, or `NOT VERIFIED` with direct evidence.

| # | Acceptance Criterion | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Frontend works correctly | **PASS** | `next build` (`17/17` routes), Playwright E2E (`1/1`), fixed `/` recommended dishes & `/settings` scroll |
| 2 | Backend works correctly | **PASS** | Fastify `dist/src/index.js`, `/api/health` (`200`, `40ms`), `24/24` server Vitest |
| 3 | Database works correctly | **PASS** | PostgreSQL `18.4`, `3/3` migrations, `16` tables, `47` indexes, clean eval teardown |
| 4 | Dataset is fully integrated (`120` kitchens / `3,000` dishes) | **PASS** | `pnpm db:validate` (`ok: true`, `0` CSV/JSON mismatches, `R001`–`R120`, `D0001`–`D3000`) |
| 5 | Authentication works | **PASS** | `scrypt`, `HttpOnly` cookie, `POST /api/eval/token` (`59ms`), prod `JWT_SECRET` guard |
| 6 | Per-user data isolation works | **PASS** | `commerce-api.test.ts`, `order-engine.test.ts`, `security-redteam.test.ts` |
| 7 | All 8 MCP tools work | **PASS** | `mcp-server.test.ts` + live `/mcp` `tools/list` (`26ms`, exact 8 names) |
| 8 | External MCP integration works | **PASS** *(SDK)* / **NOT VERIFIED** *(Inspector GUI)* | Official `@modelcontextprotocol/sdk` v1.32.3 client passes; manual GUI Inspector click-through not performed locally |
| 9 | MCP bearer token management works | **PASS** | Live `/settings` create → `200` on `/mcp` → reload hides plaintext → modal revoke → immediate `401` |
| 10 | Genie uses actual MCP tools | **PASS** | `connectGenieMcpBridge` (`StreamableHTTPClientTransport` to `/mcp`), verified in `genie-agent.test.ts` & `after-genie-desktop.png` |
| 11 | Multi-turn conversations work | **PASS** | `genie-agent.test.ts` (DB-backed history, memory, context resolution) |
| 12 | Dietary guardrails work (`veg`/`jain`/`eggetarian`/`nonveg`) | **PASS** | `order-engine.test.ts`, `security-redteam.test.ts`, 40-intent eval (`0` violations) |
| 13 | Allergen guardrails work (all 7 + aliases) | **PASS** | `security-redteam.test.ts`, live E2E `D0010` peanut block, 40-intent eval (`0` violations) |
| 14 | Prompt injection cannot override policies | **PASS** | All 8 poisoned descriptions tested (`security-redteam.test.ts`, live eval `#6`) |
| 15 | Order preview works | **PASS** | `CheckoutPreviewModal` + inline Genie `ORDER PREVIEW` card + `preview_order` MCP tool |
| 16 | Explicit confirmation is required | **PASS** | `memory.ts` + `mcp-client.ts` + server `placeOrder` reject missing/unconfirmed calls |
| 17 | Confirmation replay is prevented | **PASS** | Atomic `updateMany({ usedAt: null })` in `prisma.$transaction`, concurrent replay test passing |
| 18 | High-value approval (`> ₹2,000`) works | **PASS** | Server withholds `confirmation_id: null` until acknowledged; UI checkbox enforced |
| 19 | Order tracking & cancellation work | **PASS** | 5-step tracker, simulator `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`, E2E verified |
| 20 | Mobile and desktop experiences work | **PASS** | `0px` overflow across desktop/tablet/mobile, bottom tab bar, visually inspected screenshots |
| 21 | No critical reproducible runtime or security issues remain | **PASS** | Zero open critical/high defects after fixing all 12 items in `FINAL_BUG_FIX_REPORT.md` |
| 22 | Production build & automated tests pass | **PASS** | `typecheck`, `lint`, `build`, `pnpm test` (`25/25`), E2E (`1/1`), deterministic eval (`40/40`) |

---

## External Deployment Requirements Still Pending

1. **Public HTTPS hosting** for `apps/server` and `apps/web` + managed TLS PostgreSQL 16+ (see [FINAL_DEPLOYMENT_GUIDE.md](./FINAL_DEPLOYMENT_GUIDE.md)).
2. **Secret rotation:** Replace Gemini key, OpenAI key, and `JWT_SECRET` pasted in earlier local sessions before public deployment.
3. **LLM quota tier:** Use a billing-enabled API key with higher TPM headroom for burst live 40-intent evaluation.
4. **Live smoke tests & manual MCP Inspector GUI check** against the real deployed HTTPS `/mcp` URL.
