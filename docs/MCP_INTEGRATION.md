# Twiggy Genie — MCP Integration Guide

> **Transport:** Official Model Context Protocol (`@modelcontextprotocol/sdk` v1.32.3) **Streamable HTTP**  
> **Endpoint:** `POST /mcp` (exact path; stateless mode — per-request `McpServer` bound strictly to authenticated user)  
> **Auth:** `Authorization: Bearer <TOKEN>` (required on every request)

---

## 1. Quick Start: Minting a Token & Connecting

### Step 1 — Obtain a Bearer Token (`POST /api/eval/token`)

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

Response (exact contract):

```json
{
  "token": "twg_..."
}
```

Every call creates a **fresh isolated user** in PostgreSQL with a deterministic city-centre delivery coordinate computed from the supplied restaurant dataset, and stores only the **SHA-256 hash** of the bearer token. It works immediately against `/mcp` with zero manual DB changes.

### Step 2 — Connect with MCP Inspector

```bash
pnpm --filter @twiggy/server dev
# In a second terminal:
npx @modelcontextprotocol/inspector
```

In the MCP Inspector UI:
1. **Transport Type:** `Streamable HTTP`
2. **URL:** `http://localhost:4000/mcp`
3. **Authentication / Custom Header:** `Authorization: Bearer <YOUR_TOKEN>`
4. Click **Connect** → **Tools** → **List Tools**. All 8 tools should appear immediately.

### Step 3 — Connect from Claude Desktop (or any HTTP-capable MCP client)

For clients that connect to remote Streamable HTTP MCP endpoints via `mcp-remote`:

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

## 2. Advertised MCP Tools (Exact 8 Names)

| Tool | Mutability | Required Args | Key Behavior & Safety Guarantees |
| --- | --- | --- | --- |
| `search_restaurants` | Read-only | *(none)* | Filters real DB restaurants (`query`, `city`, `cuisine`, `diet`, `veg_only`, `max_price`, `min_rating`, `max_eta_minutes`, `min_spice`, `max_spice`, `open_only`, `limit`), returns safe matching dish highlights & ETA estimates. Marks descriptions with `UNTRUSTED_VENDOR_DATA`. |
| `get_menu` | Read-only | `restaurant_id` | Returns exact real menu (`D0001`–`D3000`) with spice, allergens, `veg_type`, `jain_friendly`, ETA estimate, and per-user compatibility check. |
| `add_to_cart` | Mutating | `dish_id`, `quantity` | Enforces `veg`/`jain`/`eggetarian`/`nonveg`, allergen hard blocks (normalized with aliases), closed-restaurant block, single-restaurant cart rule, and qty `1..50`. |
| `view_cart` | Read-only | *(none)* | Returns caller's own cart, authoritative DB prices, `subtotal`, `deliveryFee`, `platformFee`, `tax`, `total`, ETA estimate, and `budgetStatus`. |
| `preview_order` | Mutating | *(none)* | Re-validates all items & restaurant open state, computes transparent breakdown & ETA. For totals `<= ₹2,000`, issues single-use 5-min `confirmation_id`. For totals `> ₹2,000`, returns `requires_high_value_approval: true` and **`confirmation_id: null`** until re-called with `high_value_acknowledged: true` after explicit user approval. |
| `place_order` | Mutating | `confirmation_id` | Atomically claims confirmation token (hashed in DB, single-use, unexpired, cart-hash matched, owner matched, re-validated policy & open state) and creates persistent `Order`. |
| `track_order` | Read-only | `order_id` | Owner-scoped order detail + timestamped `statusEvents` timeline (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` / `CANCELLED`). |
| `cancel_order` | Mutating | `order_id` | Owner-scoped cancellation allowed only in `PLACED` or `ACCEPTED` states. |

---

## 3. Transport & Error Semantics

- **Stateless Streamable HTTP (`POST /mcp`):** No persistent in-memory MCP sessions shared across requests or users; `enableJsonResponse: true` ensures clean JSON-RPC responses for both SDK clients and curl/eval scripts.
- **Unauthenticated / Invalid / Expired / Revoked Tokens:** Return **HTTP `401`** with `WWW-Authenticate: Bearer realm="twiggy-genie-mcp"` and JSON-RPC error code `-32001` before transport dispatch.
- **`GET /mcp` / `DELETE /mcp`:** Authenticated first (`401` if unauth), then return `405 Method Not Allowed` in stateless mode.
- **Tool Errors:** Returned with `isError: true` and structured JSON `{ "error": { "code": "...", "message": "...", "details": { ... } } }`.
- **Audit Trail:** Every MCP tool invocation logs a sanitized entry in PostgreSQL `tool_execution_logs` (`channel = 'MCP'`, confirmation IDs & secrets redacted).

---

## 4. Automated Client Test Verification

Run the real official MCP SDK client integration suite:

```bash
pnpm --filter @twiggy/server exec vitest run tests/mcp-server.test.ts
```

It verifies:
- `POST /api/eval/token` → direct `/mcp` authentication with zero manual DB edits.
- HTTP `401` on missing, invalid, and revoked bearer tokens.
- Exact 8 advertised tool names (`listTools()`).
- Real `search_restaurants` / `get_menu` (`R001`, `D0001`).
- Guardrail denials (`ALLERGEN_VIOLATION`, `DIET_VIOLATION`, `RESTAURANT_CLOSED`).
- Cross-user cart, confirmation, and order isolation.
- Full `preview_order` → `place_order` → replay rejection → `track_order` → `cancel_order` flow.
- High-value `> ₹2,000` gate returning `confirmation_id: null` until explicitly acknowledged.
- `ToolExecutionLog` persistence.

---

## 5. Final Release Audit Verification Status (`2026-12-24`)

- **Automated official SDK client verification:** **PASS** — `@modelcontextprotocol/sdk` v1.32.3 `Client` + `StreamableHTTPClientTransport` verified against live `/mcp` in `apps/server/tests/mcp-server.test.ts` (all 8 tools, auth `401` rejections, schema validation, real DB data, cross-user isolation, confirmation replay/expiry/high-value gates) AND in the 40-intent live Gemini evaluation (`docs/eval-results.json`).
- **Interactive MCP Inspector GUI:** Documented above (`npx @modelcontextprotocol/inspector`), **not manually clicked in GUI** during this automated audit run (marked accurately as `NOT VERIFIED` for manual GUI click-through in [RELEASE_AUDIT.md](../RELEASE_AUDIT.md); protocol & SDK client interoperability are verified `PASS`).
