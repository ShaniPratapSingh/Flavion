# FLAVION — Phase 9 Performance Report

> **Measured:** 2026-12-25  
> **Tooling:** Next.js 15.5.31 production build (`next start --port 3000`) + Fastify production (`dist/src/index.js`) + Google Chrome headless via Playwright `PerformanceObserver` (`qa-perf.mjs`)  
> **Note:** Lighthouse CLI was not installed globally in this environment, so Core Web Vitals (`LCP`, `FCP`, `CLS`), transfer sizes, and DOM metrics were collected directly from Chrome's `PerformanceNavigationTiming`, `PerformanceResourceTiming`, and `PerformanceObserver` APIs on real production builds.

---

## 1. Before vs. After — Real Measured Core Web Vitals & Payloads

| Route | Viewport | Metric | Before (Phase 8) | After (Phase 9) | Delta |
| --- | --- | --- | ---: | ---: | ---: |
| `/` | Desktop (`1440×900`) | **LCP** (warm) | `648 ms` | **`208 ms`** | **−67.9%** |
| `/` | Desktop (`1440×900`) | **Image transfer** | `780 KB` | **`216 KB`** | **−72.3%** |
| `/` | Desktop (`1440×900`) | **JS transfer** | `9 KB` | **`7 KB`** | **−22.2%** |
| `/` | Desktop (`1440×900`) | **CLS** | `0` | **`0`** | Maintained |
| `/` | Desktop (`1440×900`) | **`fetchpriority="high"` LCP imgs** | `0` | **`1`** | Fixed |
| `/` | Tablet (`768×1024`) | **LCP** | `132 ms` | `172 ms` | Fast (`<200ms`) |
| `/` | Mobile (`375×812`) | **Horizontal overflow** | **`133 px`** | **`0 px`** | **Fixed (100%)** |
| `/explore` | Desktop (`1440×900`) | **JS transfer** | `17 KB` | **`8 KB`** | **−52.9%** |
| `/explore` | Desktop (`1440×900`) | **CLS** | `0.0085` | **`0.0065`** | **−23.5%** |
| `/genie` | Desktop (`1440×900`) | **LCP** | `124 ms` | **`76 ms`** | **−38.7%** |
| `/genie` | Desktop (`1440×900`) | **CLS** | `0.0291` | **`0.0079`** | **−72.9%** |
| `/restaurants/R001` | Desktop (`1440×900`) | **JS transfer** | `5 KB` | **`4 KB`** | **−20.0%** |
| `/restaurants/R001` | Desktop (`1440×900`) | **CLS** | `0.0085` | **`0.0065`** | **−23.5%** |
| `/orders` | Desktop (`1440×900`) | **CLS** | `0.0085` | **`0.0065`** | **−23.5%** |
| `/preferences` | Desktop (`1440×900`) | **CLS** | `0.0085` | **`0.0065`** | **−23.5%** |

*Honest note on cold image transcode:* On the very first uncached hit to `/` desktop after rebuilding `.next`, Next.js server-side AVIF transcoding of the external Unsplash hero image took ~`2,004 ms` LCP (`img=230 KB`). Immediately once cached, LCP dropped to **`208 ms`** (desktop), **`172 ms`** (tablet), and **`284 ms`** (mobile).

---

## 2. Production Bundle Breakdown (`next build`)

- **Shared First Load JS:** `103 kB`
- **Static pages generated:** `17 / 17` (`/` uses ISR with `revalidate: 60`s!)
- Key route sizes:
  - `/` — `2.45 kB` page JS (`172 kB` First Load JS, ISR `1m`)
  - `/explore` & `/restaurants` — `138 B` page JS (`145 kB` First Load JS)
  - `/genie` — `6.74 kB` page JS (`183 kB` First Load JS)
  - `/orders` — `1.6 kB` (`128 kB` First Load JS)
  - `/orders/[id]` — `3.02 kB` (`144 kB` First Load JS)
  - `/restaurants/[id]` — `3.61 kB` (`130 kB` First Load JS)
  - `/login` — `1.84 kB` (`121 kB` First Load JS)
  - `/signup` — `2.62 kB` (`137 kB` First Load JS)
  - `/preferences` — `2.64 kB` (`144 kB` First Load JS)
  - `/profile` — `2.44 kB` (`144 kB` First Load JS)
  - `/settings` — `2.85 kB` (`130 kB` First Load JS)
  - `/icon.svg`, `/opengraph-image`, `/robots.txt`, `/sitemap.xml` — generated statically

---

## 3. Optimizations Applied

1. **Image Optimization (`next.config.ts` + `CuisineImage`):** Enabled AVIF/WebP negotiation, tailored `deviceSizes`/`imageSizes`, `remotePatterns` for `images.unsplash.com`, responsive `sizes`, `priority` + `fetchPriority="high"` on LCP hero & banner images, and native `loading="lazy"` on below-the-fold cards.
2. **Parallel SSR Fetching + ISR (`app/page.tsx`):** Fetched featured restaurants and recommended dishes concurrently via `Promise.all` with `next: { revalidate: 60 }` (zero client request waterfall).
3. **Dynamic Code-Splitting (`cart-panel.tsx`):** Loaded `CheckoutPreviewModal` lazily via `next/dynamic({ ssr: false })` only when the user actually clicks *Preview order*.
4. **Memoized Context (`providers.tsx`):** Wrapped `AppProviders` context value in `useMemo` to eliminate redundant consumer re-renders.
5. **CSS Rendering Containment (`globals.css`):** Added `.cv-auto-card` (`content-visibility: auto; contain-intrinsic-size: auto 310px`) for below-the-fold restaurant and menu card grids.
6. **Variable Web Fonts (`layout.tsx`):** Retained lean variable WOFF2 files for `Plus_Jakarta_Sans` and `Fraunces` with `display: 'swap'`.
7. **Header Hardening:** Disabled `X-Powered-By` header (`poweredByHeader: false`).

---

## 4. Remaining Performance Opportunities

- Self-host or mirror verified local WebP/AVIF food photography under `apps/web/public/` if external CDN latency matters in offline/restricted evaluation environments.
- Run a full Google Lighthouse CLI audit against the final live HTTPS deployment URL once hosted.
