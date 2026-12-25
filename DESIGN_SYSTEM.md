# FLAVION — Design System Specification

> **Brand:** **FLAVION**  
> **AI Assistant:** **Flavion Genie**  
> **Tagline:** *Taste meets intelligence.*  
> **Design Direction:** Editorial Indian food-commerce meets calm, high-craft technology — warm ivory surfaces, crisp charcoal ink, refined terracotta-coral accents, generous whitespace, restrained elevation, and WCAG 2.2 AA contrast across every interactive surface.

---

## 1. Color Tokens (`apps/web/src/app/globals.css`)

Every foreground/background pairing was mathematically verified against **WCAG 2.2 AA** (`≥ 4.5:1` for normal text, `≥ 3.0:1` for non-text UI boundaries):

| Token | Hex | Role | Verified Contrast |
| --- | --- | --- | --- |
| `--surface` | `#faf7f2` | Primary Warm Ivory canvas | — |
| `--surface-soft` | `#f1ece3` | Soft Cream chips, skeletons, inline code | — |
| `--surface-elevated` | `#ffffff` | Cards, panels, modals, inputs | — |
| `--ink` | `#1a1614` | Primary Deep Charcoal text | **16.81:1** on `--surface` |
| `--ink-muted` | `#575049` | Supporting Slate copy | **7.42:1** on `--surface` |
| `--ink-subtle` | `#6c645b` | Captions, metadata, placeholders | **5.44:1** on `--surface`, **5.81:1** on white |
| `--border` | `#e5ddd0` | Soft Neutral dividers | Decorative |
| `--border-strong` | `#cfc5b6` | Card outlines | Structural |
| `--border-control` | `#8c8173` | Interactive inputs, selects, buttons | **3.57:1** on `--surface` (WCAG 1.4.11) |
| `--brand` | `#c2411c` | Primary terracotta-coral actions & links | **5.16:1** with white, **4.68:1** on `--brand-soft` |
| `--brand-hover` | `#a33312` | Primary hover state | **6.91:1** with white |
| `--brand-accent` | `#e8592b` | Non-text flame icons / dots ONLY | Decorative |
| `--brand-soft` | `#fff1eb` | Active nav, soft badges | — |
| `--safe` | `#166534` | Dietary / allergen safety & confirmed | **6.59:1** on `--safe-soft` (`#edf9f0`) |
| `--warn` | `#92400e` | Order preview / high-value warnings | **6.60:1** on `--warn-soft` (`#fef6e7`) |
| `--danger` | `#991b1b` | Errors, allergies hard-block, closed | **7.60:1** on `--danger-soft` (`#fef2f2`) |

- `color-scheme: light` declared on `:root`.
- `@media (forced-colors: active)` restores `Highlight` outlines for Windows High Contrast mode.

---

## 2. Typography

- **Display / Editorial Headings:** `Fraunces` (variable WOFF2 via `next/font/google`, `display: 'swap'`)
- **UI / Body / Prices:** `Plus Jakarta Sans` (variable WOFF2 via `next/font/google`, `display: 'swap'`, `tabular-nums` for prices, ratings, quantities, and timings)
- **Identifiers / MCP Tool Logs:** System monospace (`ui-monospace, SFMono-Regular, Menlo, monospace`)

| Role | Size & Weight | Line Height |
| --- | --- | --- |
| Hero Display (`<h1>`) | `36px → 60px` Fraunces `600` | `1.08` |
| Page Title (`<h1>`) | `24px → 30px` Fraunces `600` | `1.2` |
| Section Heading (`<h2>`) | `24px → 30px` Fraunces `600` | `1.2` |
| Card Heading (`<h3>`) | `14px → 18px` Sans `600` | `1.35` |
| Body | `14px → 16px` Sans `400` | `1.6` |
| Labels / Badges | `11px → 12px` Sans `600` | `1.3` |

---

## 3. Core Reusable Components (`apps/web/src/components/`)

| Component | File | Purpose |
| --- | --- | --- |
| `BrandLogo` | `ui.tsx` | Vector cloche + sparkle mark + `FLAVION` + *Taste meets intelligence* (`light`/`dark` tones) |
| `Button` | `ui.tsx` | Standardized `primary`, `secondary`, `outline`, `ghost`, `danger` variants & `sm`/`md`/`lg` touch targets |
| `VegTypeBadge` | `ui.tsx` | Icon/dot + text labels for `Veg`, `Egg`, `Non-Veg`, and `Jain` (never color-only) |
| `SpiceMeter` | `ui.tsx` | Accessible 0–5 flame meter with `aria-label` |
| `SafetyChip` | `ui.tsx` | Forest-green shield status indicator |
| `CuisineImage` | `ui.tsx` | Next.js `<Image fill>` with AVIF/WebP, responsive `sizes`, `priority`/`fetchPriority`, smooth fallback |
| `ModalDialog` | `ui.tsx` | Native `<dialog>` with `useId()`, `showModal()`, and `pointerdown`+`pointerup` light-dismiss |
| `EmptyState` | `ui.tsx` | Unified empty-state pattern with icon, heading, helper text, and CTA |
| `Skeleton` | `ui.tsx` | Layout-stable pulse placeholder |
| `PriceBreakdown` | `price-breakdown.tsx` | Shared INR breakdown across Cart, Checkout Preview, Genie Preview Card, and Order Receipt |
| `SafeMarkdown` | `safe-markdown.tsx` | XSS-safe React markdown renderer (headings, bold, italic, code, lists) for Genie replies |
| `RestaurantCard` | `restaurant-card.tsx` | Uniform `aspect-[16/10]` card with open/closed badge, rating, ETA, hours, and ID |
| `LandingHeader` / `HeroComposer` | `landing-client.tsx` | Sticky top bar with mobile slide-down menu, Cart badge, and 5 quick prompts |
| `AppShell` | `app-shell.tsx` | 3-column desktop shell (`100dvh`), tablet drawer, and **mobile bottom nav bar** (`pb-safe`) |
| `CartPanel` | `cart-panel.tsx` | Live PostgreSQL-backed cart + dynamically imported `CheckoutPreviewModal` |
| `CheckoutPreviewModal` | `checkout-preview-modal.tsx` | Distinct `ORDER PREVIEW` state + `> ₹2,000` explicit acknowledgement checkbox |

---

## 4. Motion Principles

- Wrapped in `<MotionConfig reducedMotion="user">` (`providers.tsx`).
- Global `@media (prefers-reduced-motion: reduce)` rule disables transitions & smooth scrolling.
- Subtle motion only: dialog entrance (`160ms`), hero composer settle (`350ms`), chat message entrance (`200ms`), and slight image scale on card hover (`300ms`). Zero constant background floating or parallax.
