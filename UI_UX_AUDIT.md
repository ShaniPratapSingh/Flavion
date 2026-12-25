# FLAVION — Phase 9 UI/UX Audit (Pre-Optimization Baseline)

> **Audit Date:** 2026-12-25  
> **Scope:** Complete inspection of `apps/web` (all 13 routes, 7 components, 3 lib modules, `globals.css`, `layout.tsx`, `next.config.ts`).  
> **Method:** Line-by-line source audit + mathematical WCAG 2.2 AA luminance calculations + live DOM/browser baseline checks. Only verified real issues are listed below.

---

## 1. Brand Identity & Consistency

| # | Severity | Location | Verified Issue | Planned Phase 9 Fix |
| --- | --- | --- | --- | --- |
| B1 | High | `ui.tsx`, `layout.tsx`, `app-shell.tsx`, `page.tsx`, `login/page.tsx`, `genie/page.tsx` | UI copy and logo still display **Twiggy Genie** instead of **FLAVION** / **Flavion Genie** (`Taste meets intelligence.`). | Standardize all visible brand copy, logo mark, metadata, and empty states to **FLAVION** & **Flavion Genie** without altering backend APIs or package contracts. |
| B2 | Medium | `app/layout.tsx`, `app/page.tsx`, `app/explore/`, `app/restaurants/`, etc. | Missing per-route page `<title>`, Open Graph tags, Twitter cards, canonical URLs, `icon.svg` favicon, `robots.ts`, and `sitemap.ts`. Private authenticated routes are not marked `noindex`. | Add full Next.js App Router metadata, vector favicon (`icon.svg`), `opengraph-image.tsx`, `robots.ts` (blocking private routes), `sitemap.ts`, and semantic route titles. |

---

## 2. Visual Hierarchy, Color Contrast & Design System (WCAG 2.2 AA)

| # | Severity | Location | Verified Issue | Planned Phase 9 Fix |
| --- | --- | --- | --- | --- |
| C1 | **Critical** | `globals.css` (`--brand: #f25c2a`) | White text on `--brand` measures **3.31:1** (fails WCAG AA 4.5:1); `--brand` text on `--brand-soft (#fff0ea)` measures **2.98:1** (fails AA). | Shift interactive primary brand text/button fill to `#c2411c` (**5.16:1** with white, **4.68:1** on `#fff1eb`); hover `#a33312` (**6.91:1**). Reserve brighter `#e8592b` strictly for decorative SVG accents. |
| C2 | **High** | `globals.css` (`--ink-subtle: #8b837a`) | Subtle text on warm ivory `#fbf8f3` measures **3.52:1** and on white **3.73:1** (fails AA 4.5:1). | Darken `--ink-subtle` to `#6c645b` (**5.44:1** on `#faf7f2`, **5.81:1** on white); deepen `--ink-muted` to `#575049` (**7.42:1**). |
| C3 | Medium | `globals.css` | Form input borders use `#d6ccbd` (**1.71:1** non-text contrast on white), below WCAG 1.4.11 (`3:1` for UI boundaries). No `color-scheme: light` or `@media (forced-colors: active)` fallback. | Add `--border-control: #8c8173` (**3.57:1** on `#faf7f2`) for inputs/selects/checkboxes; declare `color-scheme: light` and forced-colors outline rules. |
| C4 | Medium | Multiple pages | Repeated raw Tailwind button, card, badge, empty-state, and price-breakdown markup duplicated across `CartPanel`, `CheckoutPreviewModal`, `Orders`, `Restaurants`, `Login`, `Signup`, `Preferences`, `Profile`, and `Settings`. | Extract clean reusable primitives in `components/ui.tsx` and `components/restaurant-card.tsx` / `components/price-breakdown.tsx`. |

---

## 3. Homepage & Discovery Experience

| # | Severity | Location | Verified Issue | Planned Phase 9 Fix |
| --- | --- | --- | --- | --- |
| H1 | Medium | `app/page.tsx` | Missing **"Recommended dishes"**, **"Meet Flavion Genie"**, **"Smart dietary preferences"**, and **"Final call to action"** sections; top navbar lacks Cart button & mobile navigation menu; hero headline uses old brand copy. | Upgrade homepage with full 10-section editorial layout backed by real PostgreSQL restaurants **and** real recommended dishes (`GET /api/dishes/search`), responsive navbar with Cart link, and prominent Genie composer. |
| H2 | Medium | `components/explore-view.tsx` | No dish-level search results / spice filter / quick clear-filters action; `CuisineImage` crops without responsive `sizes` or `fetchPriority="high"` on LCP hero. | Add spice & quick-reset filters, refined restaurant cards with uniform aspect ratios, honest open/closed badges, and crisp empty states. |
| H3 | Low | `app/restaurants/[id]/page.tsx` | Dish cards lack cuisine/visual thumbnail context and consistent button height alignment; vendor description notice could more clearly distinguish passive untrusted info. | Polish menu header, sticky filter toolbar, clean dish cards with image thumbnail accent, spice meter, allergen pills, and clear disabled/restricted state. |

---

## 4. Flavion Genie Workspace

| # | Severity | Location | Verified Issue | Planned Phase 9 Fix |
| --- | --- | --- | --- | --- |
| G1 | High | `app/genie/page.tsx` | Assistant replies render as raw `whitespace-pre-wrap` plain text — **no markdown rendering** (`**bold**`, headings, bullet lists, numbered recommendations look like raw asterisks in chat!). | Build a lightweight, **zero-HTML-injection (XSS-safe)** React markdown renderer for headings, bold, italic, inline code, bullet/numbered lists, and links. |
| G2 | Medium | `app/genie/page.tsx` | Inline `RichToolCards` lack food thumbnails, spice level, preparation time, and allergen tags; no inline **order preview card** when `preview_order` completes. | Upgrade recommendation cards with thumbnails, spice meter, prep time, allergen pills, ratings, and Add-to-cart; render a structured inline **Order Preview summary card** (clearly distinct from confirmed order) when `preview_order` runs. |
| G3 | Medium | `app/genie/page.tsx` | Empty state shows only 4 suggested prompts (missing high-protein & dairy-free vegetarian examples); mobile composer sits below inner scroll rather than respecting `dvh` & safe-area inset for mobile keyboards. | Upgrade empty state (`"Hello, I'm Genie. What are you craving today?"`) with 5 crisp prompt cards; use `100dvh` layout & `pb-[env(safe-area-inset-bottom)]` so mobile keyboard never covers input. |
| G4 | Low | `components/app-shell.tsx` | On mobile (`< lg`), navigation relies solely on a hamburger drawer with no quick bottom tab bar for Genie / Explore / Orders / Cart / Profile. | Add a sleek mobile bottom navigation bar (`Genie`, `Explore`, `Orders`, `Cart`, `Profile`) with ≥44px touch targets and safe-area padding. |

---

## 5. Checkout, Order Tracking & Accessibility

| # | Severity | Location | Verified Issue | Planned Phase 9 Fix |
| --- | --- | --- | --- | --- |
| A1 | **High** | `components/ui.tsx` (`ModalDialog`) | Hardcoded `id="modal-heading"` causes duplicate DOM IDs if multiple dialogs ever mount simultaneously; click-outside handler uses single `onClick` instead of `pointerdown`/`pointerup` outside check (accidental dismiss on text-selection drag!). | Switch to React `useId()`, keep native `<dialog>.showModal()` (no redundant ARIA), add `pointerdown`+`pointerup` light-dismiss fallback matching modern-web-guidance `dialog` guide. |
| A2 | Medium | `app/orders/[id]/page.tsx` | 5-step tracker looks boxy in 2-col mobile grid; lacks clear live-sync timestamp / manual refresh button and clear distinction between `ORDER PREVIEW` vs `ORDER CONFIRMED`. | Upgrade to sleek progress rail (horizontal stepper on desktop, vertical timeline on mobile) with live-refresh indicator, manual refresh button, and clear receipt/timeline hierarchy. |
| A3 | Medium | `components/ui.tsx`, `app/page.tsx` | `CuisineImage` uses unoptimized raw `<img>` without `width`/`height` attributes, no `fetchPriority="high"` on LCP hero image, and `next.config.ts` sets `images: { unoptimized: true }`. | Enable Next.js `images.remotePatterns` for `images.unsplash.com` (keeping safe fallback + explicit `width`/`height`/`sizes`), add `fetchPriority="high"` (`eager`) on hero LCP image and `loading="lazy"` on below-the-fold cards. |
| A4 | Low | `components/providers.tsx` | Toast container has `aria-live="polite"` with no close button or error-role escalation (`role="alert"` for errors). | Add dismiss button with accessible label and proper urgency semantics (`role="alert"` for errors, `role="status"` for info/success). |
| A5 | Low | `app/layout.tsx` | `<main id="main-content">` isn't paired with `tabIndex={-1}`, and `Skip to main content` link relies on CSS without checking contrast. | Add `tabIndex={-1}` on `<main>` targets and ensure skip link meets WCAG contrast with visible focus ring. |

---

## 6. Performance Risks Identified

| # | Area | Issue | Optimization Plan |
| --- | --- | --- | --- |
| P1 | Images | `images: { unoptimized: true }` bypasses Next.js AVIF/WebP optimization & responsive `srcset`; raw `<img>` lacks `width`/`height` and LCP `fetchPriority`. | Configure `remotePatterns` + `formats: ['image/avif', 'image/webp']`, use `next/image` / prioritized `<img>` with explicit aspect ratio & `sizes`. |
| P2 | Landing page SSR | `page.tsx` fetches only featured restaurants (`limit=6`); add parallel `Promise.all` fetch for recommended dishes so there is zero request waterfall. | Fetch featured restaurants + recommended safe dishes concurrently with `Promise.all`. |
| P3 | Re-renders & bundle | `CartPanel` & `CheckoutPreviewModal` imported eagerly in `AppShell`; `AppProviders` context value recreated every render. | Memoize context value with `useMemo`, dynamically import `CheckoutPreviewModal` only when needed, avoid unnecessary state churn. |
| P4 | Long lists & scroll | Below-the-fold Explore/Menu grids can benefit from `content-visibility: auto` with `contain-intrinsic-size` and debounced search. | Apply `content-visibility: auto` cautiously on below-the-fold card grids (never above-the-fold) while preserving `AbortController` + debounce. |
| P5 | Fonts | `Plus_Jakarta_Sans` and `Fraunces` loaded cleanly via `next/font/google`, both with `display: 'swap'`; specify explicit weights used to trim font payloads. | Restrict font weights to actually used values (`400, 500, 600, 700` sans; `500, 600, 700` serif) for leaner WOFF2 subsets. |
