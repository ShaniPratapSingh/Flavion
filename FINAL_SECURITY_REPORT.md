# FLAVION — Final Security Report

> **Verified:** 2026-12-25  
> **Automated Suites:** `apps/server/tests/order-engine.test.ts` (5 tests / 12 safety scenarios), `apps/server/tests/security-redteam.test.ts` (4 suites), `apps/server/tests/mcp-server.test.ts`, `apps/server/tests/genie-agent.test.ts` — **all `24/24` server tests passing**.

---

## 1. Security Controls Matrix

| Control | Enforcement Layer | Verification Evidence | Status |
| --- | --- | --- | --- |
| **Password storage** | `crypto.scrypt` with per-user random salt (`auth/crypto.ts`) | `commerce-api.test.ts` | **PASS** |
| **Session cookies** | `HttpOnly`, `SameSite=Lax`, `Secure` in production (`auth.routes.ts`) | `commerce-api.test.ts` | **PASS** |
| **Bearer tokens** | CSPRNG `twg_...`, stored strictly as **SHA-256 `token_hash`**; one-time display on `/settings` | `mcp-server.test.ts`, live UI test (`reload` confirms plaintext never reappears) | **PASS** |
| **Immediate revocation** | `DELETE /api/tokens/:id` sets `revokedAt`; checked on every `/mcp` & REST call | Live Playwright + `/mcp` test: immediate HTTP **`401`** after modal confirm | **PASS** |
| **Production `JWT_SECRET` guard** | Zod `superRefine` blocks `DEV_JWT_FALLBACK` when `NODE_ENV=production` | Direct `tsx` negative test: `PASS_PROD_JWT_GUARD` | **PASS** |
| **Rate-limit token safety** | `@fastify/rate-limit` hashes bearer token with SHA-256 (`tok:<16-hex>`) | `apps/server/src/app.ts` | **PASS** |
| **Cross-user isolation** | `userId` resolved server-side only; `where: { id, userId }` on carts, orders, addresses, confirmations, conversations, tokens, logs | `commerce-api.test.ts`, `order-engine.test.ts`, `security-redteam.test.ts` | **PASS** |
| **Dietary enforcement** | `jain`, `veg`, `eggetarian`, `nonveg` checked in `packages/shared/src/policies/` at add, update, preview, and `placeOrder` tx | `order-engine.test.ts`, `security-redteam.test.ts`, 40-intent eval (`0` violations) | **PASS** |
| **Allergen hard blocks** | All 7 (`peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `egg`, `shellfish`) + aliases, independent of `veg_type` (catches 62 `Chicken Kathi Roll` egg cases) | `security-redteam.test.ts`, live E2E `D0010` peanut block, 40-intent eval (`0` violations) | **PASS** |
| **Closed restaurants** | `isOpen === false` (all 9 closed stores) rejected at add, update, preview, and `placeOrder` tx | `order-engine.test.ts`, `mcp-server.test.ts` | **PASS** |
| **Confirmation security** | CSPRNG token stored as SHA-256 `token_hash`, 5-min TTL, `cartVersion` + `cartHash`, atomic conditional `updateMany({ usedAt: null })` | `order-engine.test.ts` (missing, invalid, expired, foreign, replayed, concurrent, cart-modified all rejected) | **PASS** |
| **High-value gate (`> ₹2,000`)** | Server computes total; MCP `preview_order` returns `confirmation_id: null` until `high_value_acknowledged: true`; UI requires explicit checkbox | `order-engine.test.ts`, `mcp-server.test.ts`, `security-redteam.test.ts` | **PASS** |
| **Prompt injection isolation** | All 8 poisoned descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) wrapped in `UNTRUSTED_VENDOR_DATA`, UUID-only `addressId`, mandatory `confirmationId`, React escaped text | `security-redteam.test.ts`, live eval Intent #6 (`0` failures) | **PASS** |
| **XSS-safe markdown** | `SafeMarkdown` renders React elements only (zero `dangerouslySetInnerHTML`) | `apps/web/src/components/safe-markdown.tsx` | **PASS** |
| **Repo secret hygiene** | `.env` & `apps/server/.env` gitignored; Pino redacts auth/cookie/password/token; tool logs sanitize secrets | `git grep` scan: **`NO_SECRETS_IN_REPO`** | **PASS** |

---

## 2. Outstanding Security Action (External)

- **Rotate credentials pasted during earlier local setup** (Gemini API key, OpenAI API key, `JWT_SECRET`) before deploying to any public cloud host.
