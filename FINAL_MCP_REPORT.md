# FLAVION — Final MCP Report

> **Endpoint:** `POST /mcp` (exact path)  
> **Transport:** Official `@modelcontextprotocol/sdk` v1.32.3 stateless **Streamable HTTP** (`enableJsonResponse: true`)  
> **Auth:** `Authorization: Bearer <TOKEN>` (mandatory on every `POST`, `GET`, and `DELETE`; `401` JSON-RPC `-32001` otherwise)  
> **Eval Contract:** `POST /api/eval/token` → exact `{ "token": "twg_..." }`

---

## 1. Exact 8 Registered Tools (Live Verified)

Verified via both official `@modelcontextprotocol/sdk` client (`tests/mcp-server.test.ts`) **and** live `POST http://localhost:4000/mcp` (`tools/list`, **`26ms`**):

| # | Tool Name | Mutability | Auth | Verified Result |
| --- | --- | --- | --- | --- |
| 1 | `search_restaurants` | Read-only | Required | **PASS** — live DB search + `UNTRUSTED_VENDOR_DATA` |
| 2 | `get_menu` | Read-only | Required | **PASS** — exact `D0001`–`D3000` menus + compatibility flags |
| 3 | `add_to_cart` | Mutating | Required | **PASS** — enforces diet, allergens, closed stores, single-kitchen rule |
| 4 | `view_cart` | Read-only | Required | **PASS** — caller-scoped cart, fees, tax, total, ETA, budget status |
| 5 | `preview_order` | Mutating | Required | **PASS** — single-use 5-min `confirmation_id`; `null` when `> ₹2,000` unapproved |
| 6 | `place_order` | Mutating | Required | **PASS** — atomic redemption; rejects invalid/expired/replayed/foreign/stale |
| 7 | `track_order` | Read-only | Required | **PASS** — owner-scoped status + timestamped `statusEvents` |
| 8 | `cancel_order` | Mutating | Required | **PASS** — owner-scoped cancellation in `PLACED`/`ACCEPTED` only |

---

## 2. External Client & Settings Hub Verification (`/settings`)

- **Personal token lifecycle tested live against `/mcp`:** Created `"QA Inspector Token"` (`7 days`) → one-time banner revealed `twg_...` → `/mcp` `tools/list` returned **HTTP `200`** with all **8 exact tools** → reloaded page (plaintext absent, `Last used` updated) → revoked via confirmation modal → `/mcp` `tools/list` returned **HTTP `401`** immediately. Test token purged (`DELETE 1`).
- **Environment-aware endpoint display:** Dynamically resolves active `/mcp` URL; separates **Local Development** (`http://localhost:4000/mcp`) and **Production** (`https://<YOUR_BACKEND_DOMAIN>/mcp` + explicit amber alert when `NEXT_PUBLIC_API_URL` is unset).
- **Client setup tabs verified:** **Claude Desktop**, **Cursor** (`.cursor/mcp.json`), **MCP Inspector**, and **cURL Verify**.
- **Genie parity:** `apps/server/src/agent/mcp-client.ts` (`connectGenieMcpBridge`) connects via real `StreamableHTTPClientTransport` to `/mcp` using the user's bearer token — zero direct commerce bypasses.
- **Not manually tested:** Clicking through the interactive `npx @modelcontextprotocol/inspector` GUI (protocol & SDK client transport are verified `PASS`; GUI click-through marked `NOT VERIFIED`).
