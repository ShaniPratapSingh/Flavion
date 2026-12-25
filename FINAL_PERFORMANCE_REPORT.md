# FLAVION — Final Performance Report

> **Measured:** 2026-12-25 on production builds (`next start` + Fastify `dist/src/index.js` + PostgreSQL `18.4` + headless Google Chrome)

---

## 1. Frontend Core Web Vitals & Payload Improvements (Before Phase 9 → Final)

| Route | Viewport | Metric | Before | After | Delta |
| --- | --- | --- | ---: | ---: | ---: |
| `/` | Desktop `1440×900` | LCP (warm) | `648 ms` | **`208 ms`** | **−67.9%** |
| `/` | Desktop `1440×900` | Image transfer | `780 KB` | **`216 KB`** | **−72.3%** |
| `/` | Desktop `1440×900` | JS transfer | `9 KB` | **`7 KB`** | **−22.2%** |
| `/` | Desktop `1440×900` | CLS | `0` | **`0`** | Maintained |
| `/` | Mobile `375×812` | Horizontal overflow | `133 px` | **`0 px`** | **−100%** |
| `/explore` | Desktop `1440×900` | JS transfer | `17 KB` | **`8 KB`** | **−52.9%** |
| `/explore` | Desktop `1440×900` | CLS | `0.0085` | **`0.0065`** | **−23.5%** |
| `/genie` | Desktop `1440×900` | LCP | `124 ms` | **`76 ms`** | **−38.7%** |
| `/genie` | Desktop `1440×900` | CLS | `0.0291` | **`0.0079`** | **−72.9%** |
| `/settings` | Desktop `1440×900` | `html.scrollHeight` | `2,369 px` (blank overflow bug) | **`900 px`** | **Fixed** |

- **Shared First Load JS:** `103 kB` · `17/17` routes statically generated/ISR (`/` revalidates every `60s`, `CheckoutPreviewModal` dynamically code-split, AVIF/WebP image optimization enabled, `content-visibility: auto` on below-the-fold grids, memoized `AppProviders` context).

---

## 2. Backend API, Database & MCP Latency (Live Local Measurements)

| Endpoint / Operation | Latency | Notes |
| --- | ---: | --- |
| `GET /api/health` | **`40 ms`** | HTTP `200`, 4 parallel `count()` queries |
| `GET /api/restaurants?city=Bengaluru&openOnly=true` | **`18 ms`** | Uses `restaurants_city_is_open_idx` |
| `GET /api/dishes/search?city=Bengaluru&diet=veg&excludeAllergens=peanut&maxPrice=300` | **`14 ms`** | DB-level `NOT (allergens && ...)` pushdown + JS alias double-check |
| `POST /api/eval/token` | **`59 ms`** | Provisions fresh user + profile + city centroid address + `scrypt` hash + SHA-256 token |
| `POST /mcp` (`tools/list`, Bearer auth) | **`26 ms`** | Stateless `McpServer` + exact 8 tools |
| PostgreSQL `EXPLAIN ANALYZE` (`NOT allergens && '{peanut}' LIMIT 20`) | **`0.118 ms`** | `16` shared buffer hits (`dishes_allergens_idx` GIN available for selective matches) |
| 40-intent deterministic MCP eval (full E2E) | **`92.5 ms` avg** (`3,732 ms` total) | 40 fresh users + `/mcp` round-trips + DB verification |

---

## 3. Remaining Optimization Opportunities

- **LLM token footprint:** Trimming verbose `matching_dishes` / `get_menu` fields before returning to the LLM (and instructing early termination after 3–4 zero-match searches) will reduce input tokens per live intent (`23k–60k` currently) and prevent free-tier TPM throttling.
- **External Lighthouse:** Run full Lighthouse CLI against the final deployed HTTPS domain once provisioned.
