# FLAVION — Phase 9 UI Quality Assurance Report

> **Executed:** 2026-12-25  
> **Browser:** Google Chrome (headless Playwright) against real production builds (`next start` on `:3000` + Fastify on `:4000` + PostgreSQL `twiggy_genie`)  
> **Viewports Tested:** Desktop (`1440×900`), Tablet (`768×1024`), Mobile (`375×812`)

---

## 1. Automated Multi-Viewport QA Matrix (15 Checks)

| Route | Viewport | Overflow | Broken Imgs | Lazy Deferred | Console Errors | Failed Requests | Result |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| `/` | Desktop `1440×900` | `0px` | `0` | `6` | `0` | `0` | **PASS** |
| `/` | Tablet `768×1024` | `0px` | `0` | `4` | `0` | `0` | **PASS** |
| `/` | Mobile `375×812` | `0px` *(was `133px`)* | `0` | `6` | `0` | `0` | **PASS** |
| `/explore` | Desktop `1440×900` | `0px` | `0` | `50` | `0` | `0` | **PASS** |
| `/explore` | Tablet `768×1024` | `0px` | `0` | `48` | `0` | `0` | **PASS** |
| `/explore` | Mobile `375×812` | `0px` | `0` | `56` | `0` | `0` | **PASS** |
| `/restaurants/R001` | Desktop `1440×900` | `0px` | `0` | `0` | `0` | `0` | **PASS** |
| `/restaurants/R001` | Tablet `768×1024` | `0px` | `0` | `0` | `0` | `0` | **PASS** |
| `/restaurants/R001` | Mobile `375×812` | `0px` | `0` | `0` | `0` | `0` | **PASS** |
| `/genie` | Desktop `1440×900` | `0px` | `0` | `0` | `0` | `0` | **PASS** |
| `/genie` | Tablet `768×1024` | `0px` | `0` | `0` | `0` | `0` | **PASS** |
| `/genie` | Mobile `375×812` | `0px` | `0` | `0` | `0` | `0` | **PASS** |
| `/login` | Desktop `1440×900` | `0px` | `0` | `0` | `0` | `0` | **PASS** |
| `/orders` | Desktop `1440×900` | `0px` | `0` | `0` | `0` | `0` | **PASS** |
| `/preferences` | Desktop `1440×900` | `0px` | `0` | `0` | `0` | `0` | **PASS** |

---

## 2. Full End-to-End Functional & Regression Tests

| Suite | Command | Result |
| --- | --- | --- |
| TypeScript | `pnpm typecheck` | **PASS** (`0` errors across `@twiggy/shared`, `@twiggy/server`, `@twiggy/web`) |
| ESLint | `pnpm lint` | **PASS** (`0` errors, `0` warnings) |
| Production Build | `pnpm build` | **PASS** (`17/17` static/ISR/dynamic Next.js routes + server + shared) |
| Backend & Web Vitest | `pnpm test` | **PASS** (`6/6` server files / **`24/24` tests**, `1/1` web unit test — zero regressions to M1–M6, auth, MCP, red-team, guardrails) |
| Playwright Chrome E2E | `pnpm --filter @twiggy/web test:e2e` | **PASS** (`1 passed (11.0s)` — all 10 journeys: landing, signup/login, Genie chat & live MCP tool trace, Explore filters, `R001` menu, `D0001` cart add/qty, `D0010` peanut block, `ORDER PREVIEW` dialog, place order, `PLACED → ACCEPTED` simulator, Safety/Profile/MCP Settings navigation) |

*Cleanup:* Temporary E2E user (`pw-e2e-*@twiggy.test`) deleted from PostgreSQL (`DELETE 1`).

---

## 3. Issues Discovered & Fixed During Phase 9

1. **`133px` mobile horizontal overflow on `/`:** Fixed via `overflow-x: clip`, `min-w-0` flex/grid children, and scrollable `<pre>` container inside the `#mcp` card (`133px → 0px`).
2. **WCAG 2.2 AA contrast failures:** Darkened `--brand` (`#f25c2a → #c2411c`), `--ink-subtle` (`#8b837a → #6c645b`), and added `--border-control` (`#8c8173`).
3. **Missing `<main>` landmark on `/login` & `/signup`:** Converted outer wrapper to `<main id="main-content" tabIndex={-1}>`.
4. **Duplicate modal heading ID & unsafe click-outside:** Switched `ModalDialog` to `useId()` + `pointerdown`/`pointerup` bounds check.
5. **Raw unformatted markdown in Genie chat:** Replaced plain text with XSS-safe `SafeMarkdown` React renderer.
6. **Missing SEO/branding assets:** Added `icon.svg`, `opengraph-image.tsx`, `robots.ts`, `sitemap.ts`, and per-route `layout.tsx` metadata (`noindex` on private routes).
7. **Missing mobile bottom navigation:** Added sleek sticky mobile bottom nav (`Genie`, `Explore`, `Orders`, `Profile`, `Cart`) with safe-area bottom inset.
8. **TypeScript narrowing error in `genie/page.tsx` + unused `Clock` import in `page.tsx` + Next.js 15 variable-font `weight` loader crash in `layout.tsx`:** Fixed and verified cleanly with `typecheck`, `lint`, and `next build`.

---

## 4. Visual Screenshot Inspection (`docs/screenshots/phase9/`)

Visually inspected rendered screenshots:
- `after-landing-desktop.png` (full-page 10-section homepage)
- `after-landing-mobile.png` (`375×812`)
- `after-genie-desktop.png` (live MCP tool traces + inline dish card + inline `ORDER PREVIEW` card)
- `after-explore-mobile.png` (`375×812` with bottom tab bar)
- `after-restaurant-desktop.png` (`R001` Chaat Hub 1 menu)
- `after-orders-desktop.png` (`TWG-2026-B3DC75` delivered order)
- `after-preferences-desktop.png` (allergy protection & diet defaults)

All corresponding `before-*.png` baseline captures are retained in `docs/screenshots/phase9/`.

---

## 5. Honest Remaining Limitations

1. **Cuisine-level photography (real dataset constraint):** `twiggy_genie_v1/` provides restaurant cuisine categories rather than individual per-dish photos. On `/` *Recommended dishes under ₹350*, multiple top-rated dishes from the same Street Food / Desserts cuisines naturally share their cuisine thumbnail. We did not fabricate dish photos or alter real database sorting.
2. **Restaurant names vs. cuisine labels:** A few synthetic dataset names (e.g., `Sweet Express 40` categorized as `Seafood`) reflect the original supplied `restaurants.json`, preserved verbatim per challenge rules M1.
3. **External Unsplash dependency:** Replace or mirror images under `apps/web/public/` if deploying to an air-gapped environment.
4. **Live HTTPS Lighthouse & screen-reader audit:** Still pending once hosted on a public production domain.
