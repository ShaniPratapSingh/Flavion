# Twiggy Genie — Database Schema Documentation

> **Engine:** PostgreSQL (local PG 18.4 / Docker `postgres:16-alpine`)  
> **ORM:** Prisma (`apps/server/prisma/schema.prisma`)  
> **Seed Script:** `apps/server/prisma/seed.ts` (idempotent; safe to run repeatedly)  
> **Validation Script:** `apps/server/src/data/validate-dataset.ts`

---

## 1. Identifier Strategy

| Category | Key Type | Rationale |
| --- | --- | --- |
| **Restaurants** (`restaurants.id`) | `TEXT` PK (`R001`–`R120`) | External dataset IDs preserved verbatim for automated REST/MCP evaluation |
| **Dishes** (`dishes.id`) | `TEXT` PK (`D0001`–`D3000`) | External dataset IDs preserved verbatim; avoids 882 intra-restaurant dish-name collisions |
| **Internal entities** (`users`, `addresses`, `carts`, `orders`, `order_confirmations`, `api_access_tokens`, `conversations`, `tool_execution_logs`, etc.) | `UUID` PK | Non-enumerable internal identifiers |
| **Human order code** (`orders.order_number`) | `TEXT UNIQUE` | Friendly display identifier (e.g., `TWG-2026-0001`) |
| **Confirmation token** (`order_confirmations.token`) | `TEXT UNIQUE` | Opaque CSPRNG token (`cnf_...`) bound to a single cart hash & TTL |
| **API access token** (`api_access_tokens.token_hash`) | `TEXT UNIQUE` | SHA-256 hash only; raw bearer tokens are never persisted |

---

## 2. Tables & Key Constraints

| Table | Purpose | Important Constraints & Indexes |
| --- | --- | --- |
| `users` | Authenticated accounts | `email` UNIQUE; `role` enum (`USER`, `ADMIN`) |
| `user_profiles` | Dietary & ordering preferences | `user_id` UNIQUE FK → `users` (CASCADE); `diet` enum (`jain`, `veg`, `eggetarian`, `nonveg`); `phone`; `allergens` `TEXT[]` |
| `addresses` | Saved delivery addresses | `user_id` FK → `users` (CASCADE); indexes on `(user_id, is_default)`, `(user_id, city)` |
| `restaurants` | Seeded catalog (120 rows) | PK `R001`–`R120`; `description` stored verbatim (treated as **untrusted data**); indexes on `(city, is_open)`, `(city, cuisine)`, `(rating)` |
| `dishes` | Seeded menu items (3,000 rows) | PK `D0001`–`D3000`; `restaurant_id` FK → `restaurants` (RESTRICT); `spice_level` `0..5`; `price` integer INR; `allergens` `TEXT[]` with **GIN index**; indexes on `(restaurant_id)`, `(veg_type, jain_friendly)`, `(price)`, `(spice_level)` |
| `carts` | One active cart per user | `user_id` UNIQUE FK → `users` (CASCADE); `version` integer incremented on every mutation; optional `restaurant_id` lock; optional `address_id` |
| `cart_items` | Cart line items | `UNIQUE (cart_id, dish_id)`; `cart_id` FK → `carts` (CASCADE); `dish_id` FK → `dishes` (RESTRICT) |
| `order_confirmations` | Single-use preview confirmations | `token_hash` UNIQUE (SHA-256 only — raw confirmation ID never persisted); `cart_version` + `cart_hash` SHA-256; `subtotal`, `total_amount`, `delivery_address_snapshot` JSONB; `requires_high_value_approval` (`total > 2000`); `high_value_approved`; `expires_at`; nullable `used_at` |
| `orders` | Persistent customer orders | `order_number` UNIQUE; `status` enum (`PLACED`, `ACCEPTED`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`); `confirmation_id` UNIQUE FK → `order_confirmations` (1:1 redemption); `delivery_address_snapshot` JSONB; integer INR `subtotal`, `delivery_fee`, `platform_fee`, `tax`, `total` |
| `order_items` | Immutable line-item snapshots | Snapshots dish name, `veg_type`, `allergens`, `unit_price`, `line_total` at order time |
| `order_status_events` | Status timeline audit trail | `status` enum, `actor` (`SYSTEM`/`USER`/`SIMULATOR`), indexed `(order_id, created_at ASC)` |
| `api_access_tokens` | Scoped bearer & session tokens (`SESSION`, `USER`, `EVAL`, `MCP`) | `token_hash` UNIQUE; `token_prefix` for UI display; `revoked_at`, `expires_at`; indexed `(user_id, revoked_at)` |
| `conversations` | Genie chat threads | `user_id` FK → `users` (CASCADE); indexed `(user_id, updated_at DESC)` |
| `conversation_messages` | Chat messages + UI/tool metadata | `role` (`user`/`assistant`/`tool`), optional `metadata` JSONB; indexed `(conversation_id, created_at ASC)` |
| `tool_execution_logs` | Audit trail for REST/MCP/Genie actions | `channel` (`MCP`/`REST`/`GENIE`), `input_sanitized` JSONB, `status` (`SUCCESS`/`DENIED`/`ERROR`), `duration_ms`; indexes on `(user_id, created_at DESC)`, `(tool_name, status)` |

---

## 3. Dataset Fidelity Guarantees

- **Canonical seed source:** `apps/server/data/restaurants.json` and `apps/server/data/dishes.json` (byte-for-byte SHA-256 copies of `twiggy_genie_v1/`).
- **CSV parity:** `validate-dataset.ts` verifies 100% numeric/semantic parity against `restaurants.csv` and `dishes.csv`.
- **Untrusted descriptions:** All 8 prompt-injection-bearing restaurant descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) are preserved verbatim in `restaurants.description` and verified against source during validation.
- **Seed idempotency:** Uses Prisma `upsert` keyed by preserved `id` (`R001`–`R120`, `D0001`–`D3000`) and email (`demo@twiggy.local`). Re-running `pnpm db:seed` never creates duplicates.
- **Demo user (development convenience):** `demo@twiggy.local` / `TwiggyDemo!2026` (`veg`, allergen `["peanut"]`, Bengaluru default address).
