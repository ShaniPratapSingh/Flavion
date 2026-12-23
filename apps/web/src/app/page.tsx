import { CUISINES, HIGH_VALUE_ORDER_THRESHOLD_INR, type RestaurantDto } from '@twiggy/shared';
import {
  ArrowRight,
  Clock,
  Lock,
  MessageSquareText,
  ShieldAlert,
  ShieldCheck,
  Star,
  Terminal,
} from 'lucide-react';
import Link from 'next/link';
import { HeroComposer } from '@/components/landing-client';
import { BrandLogo, CuisineImage } from '@/components/ui';
import { getCuisineMedia } from '@/lib/food-media';
import { priceBandLabel } from '@/lib/format';

async function getFeaturedRestaurants(): Promise<RestaurantDto[]> {
  const apiUrl =
    process.env.BACKEND_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:4000';
  try {
    const res = await fetch(`${apiUrl}/api/restaurants?openOnly=true&minRating=4.5&limit=6`, {
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { restaurants: RestaurantDto[] };
    return data.restaurants;
  } catch {
    return [];
  }
}

export default async function LandingPage() {
  const featured = await getFeaturedRestaurants();

  return (
    <div className="min-h-screen bg-[var(--surface)] text-[var(--ink)]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5 sm:px-8">
          <Link href="/" className="focus-ring rounded-lg">
            <BrandLogo />
          </Link>
          <nav aria-label="Primary" className="hidden items-center gap-7 text-sm font-medium text-[var(--ink-muted)] md:flex">
            <Link href="/explore" className="focus-ring rounded hover:text-[var(--ink)]">
              Explore
            </Link>
            <Link href="/restaurants" className="focus-ring rounded hover:text-[var(--ink)]">
              Restaurants
            </Link>
            <a href="#safety" className="focus-ring rounded hover:text-[var(--ink)]">
              Safety
            </a>
            <a href="#mcp" className="focus-ring rounded hover:text-[var(--ink)]">
              MCP API
            </a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="focus-ring rounded-xl px-3.5 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-soft)]"
            >
              Sign in
            </Link>
            <Link
              href="/genie"
              className="focus-ring rounded-xl bg-[var(--ink)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--brand)]"
            >
              Open Genie
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content">
        {/* Hero */}
        <section className="mx-auto max-w-7xl px-5 pt-14 pb-16 sm:px-8 lg:grid lg:grid-cols-12 lg:items-center lg:gap-12 lg:pt-20 lg:pb-24">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-[var(--safe-soft)] px-3 py-1 text-xs font-semibold text-[var(--safe)]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Allergen-safe · MCP-native · 6 Indian cities
            </span>
            <h1 className="mt-5 font-[var(--font-fraunces)] text-4xl font-semibold leading-[1.08] tracking-tight text-[var(--ink)] sm:text-6xl">
              Your cravings. Your rules.{' '}
              <span className="text-[var(--brand)]">One conversation.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--ink-muted)] sm:text-lg">
              Find your next favourite meal with an AI food assistant that understands your taste,
              budget and dietary needs — with real kitchens, transparent prices, and hard
              server-side safety guarantees.
            </p>

            <HeroComposer />
          </div>

          <div className="mt-12 lg:col-span-5 lg:mt-0">
            <div className="relative overflow-hidden rounded-3xl border border-[var(--border)] bg-white p-3 shadow-[var(--shadow-card)]">
              <CuisineImage
                cuisine="Biryani"
                alt="Fragrant Indian biryani served fresh"
                className="aspect-[4/3] w-full rounded-2xl"
              />
              <div className="mt-3 flex items-center justify-between px-2 pb-1">
                <div>
                  <p className="text-sm font-semibold">120 kitchens · 3,000 real dishes</p>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Bengaluru · Mumbai · Delhi · Hyderabad · Pune · Chennai
                  </p>
                </div>
                <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-xs font-bold text-[var(--brand)]">
                  Live DB
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Popular Cuisines */}
        <section className="border-t border-[var(--border)] bg-white py-16">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-[var(--font-fraunces)] text-3xl font-semibold tracking-tight">
                  Popular cuisines
                </h2>
                <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
                  Browse real menus filtered by your diet, allergens, spice level, and delivery ETA.
                </p>
              </div>
              <Link
                href="/explore"
                className="focus-ring hidden items-center gap-1 text-sm font-semibold text-[var(--brand)] hover:underline sm:inline-flex"
              >
                Explore all <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {CUISINES.map((cuisine) => {
                const media = getCuisineMedia(cuisine);
                return (
                  <Link
                    key={cuisine}
                    href={`/explore?cuisine=${encodeURIComponent(cuisine)}`}
                    className="focus-ring group overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] transition hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-soft)]"
                  >
                    <CuisineImage
                      cuisine={cuisine}
                      alt={`${cuisine} dishes`}
                      className="aspect-[16/10] w-full"
                    />
                    <div className="p-3.5">
                      <p className="text-sm font-semibold text-[var(--ink)] group-hover:text-[var(--brand)]">
                        {cuisine}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-[var(--ink-muted)]">
                        {media.tagline}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* Featured Restaurants (real dataset) */}
        <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-[var(--font-fraunces)] text-3xl font-semibold tracking-tight">
                Top-rated open kitchens
              </h2>
              <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
                Pulled live from PostgreSQL — exact dataset IDs preserved verbatim.
              </p>
            </div>
            <Link
              href="/restaurants"
              className="focus-ring inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand)] hover:underline"
            >
              View all <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {featured.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-[var(--border)] bg-white p-8 text-center text-sm text-[var(--ink-muted)]">
              Start the Fastify backend on port 4000 to view live featured restaurants.
            </div>
          ) : (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((r) => (
                <Link
                  key={r.id}
                  href={`/restaurants/${r.id}`}
                  className="focus-ring group overflow-hidden rounded-2xl border border-[var(--border)] bg-white transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-card)]"
                >
                  <CuisineImage
                    cuisine={r.cuisine}
                    alt={r.name}
                    className="aspect-[16/10] w-full"
                  />
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[var(--ink)] group-hover:text-[var(--brand)]">
                          {r.name}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)]">
                          {r.cuisine} · {r.city} · {priceBandLabel(r.priceBand)}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-800 tabular-nums">
                        <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                        {r.rating.toFixed(1)}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs text-[var(--ink-muted)]">
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--ink)]">
                        <Clock className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                        {r.eta ? r.eta.label : r.openHours}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--ink-subtle)]">{r.id}</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* How Genie Works */}
        <section className="border-y border-[var(--border)] bg-white py-16">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <h2 className="font-[var(--font-fraunces)] text-3xl font-semibold tracking-tight">
              How Genie works
            </h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {[
                {
                  step: '01',
                  icon: MessageSquareText,
                  title: 'Tell Genie what you crave',
                  desc: 'Chat naturally with budget, spice, timing, or diet constraints. Ambiguous requests trigger a single clear follow-up question.',
                },
                {
                  step: '02',
                  icon: ShieldCheck,
                  title: 'Hard policy checks run server-side',
                  desc: 'Every dish is verified against your veg/Jain/eggetarian diet, recorded allergens, and real restaurant open status.',
                },
                {
                  step: '03',
                  icon: Lock,
                  title: 'Preview & explicitly confirm',
                  desc: `Genie never places orders silently. You review exact charges, ETA estimates, and approve orders above ₹${HIGH_VALUE_ORDER_THRESHOLD_INR.toLocaleString('en-IN')}.`,
                },
              ].map(({ step, icon: Icon, title, desc }) => (
                <div
                  key={step}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-xl bg-[var(--brand-soft)] p-2.5 text-[var(--brand)]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-xs font-semibold text-[var(--ink-subtle)]">
                      {step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Safety & MCP Integration */}
        <section id="safety" className="mx-auto grid max-w-7xl gap-6 px-5 py-16 sm:px-8 lg:grid-cols-2">
          <div className="rounded-3xl border border-emerald-200 bg-[var(--safe-soft)] p-8">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[var(--safe)]">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              Safety-first architecture
            </span>
            <h2 className="mt-4 font-[var(--font-fraunces)] text-2xl font-semibold text-emerald-950">
              Allergies & prompt injections stopped in code
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-emerald-900/80">
              LLM prompts are never our only safeguard. Deterministic policy checks block peanut,
              tree nut, dairy, gluten, soy, egg, and shellfish conflicts at add-to-cart, update,
              preview, and order placement — while vendor descriptions are isolated as untrusted
              data.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {['Peanut', 'Tree Nut', 'Dairy', 'Gluten', 'Soy', 'Egg', 'Shellfish'].map((a) => (
                <span
                  key={a}
                  className="rounded-full border border-emerald-200 bg-white px-3 py-1 text-xs font-medium text-emerald-800"
                >
                  {a}
                </span>
              ))}
            </div>
          </div>

          <div id="mcp" className="rounded-3xl border border-[var(--border)] bg-[var(--ink)] p-8 text-[#fbf8f3]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#ff9f7d]">
              <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
              MCP-native platform
            </span>
            <h2 className="mt-4 font-[var(--font-fraunces)] text-2xl font-semibold">
              One authenticated Streamable HTTP endpoint
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#d6ccbd]">
              Connect Claude Desktop, MCP Inspector, or automated evaluators directly to{' '}
              <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs">/mcp</code>.
              Twiggy&apos;s own Genie agent calls the exact same 8 tools.
            </p>
            <pre className="mt-5 overflow-x-auto rounded-xl bg-black/40 p-4 font-mono text-xs leading-relaxed text-[#f3efe8]">
              {`POST /api/eval/token  -> { "token": "twg_..." }
POST /mcp             -> Authorization: Bearer twg_...
Tools: search_restaurants · get_menu · add_to_cart
       view_cart · preview_order · place_order
       track_order · cancel_order`}
            </pre>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 text-xs text-[var(--ink-muted)] sm:flex-row sm:px-8">
          <BrandLogo />
          <p>Twiggy Genie · Built with Next.js, Fastify, PostgreSQL, Prisma &amp; MCP.</p>
          <div className="flex gap-5">
            <Link href="/explore" className="hover:text-[var(--ink)]">
              Explore
            </Link>
            <Link href="/genie" className="hover:text-[var(--ink)]">
              Genie
            </Link>
            <Link href="/settings" className="hover:text-[var(--ink)]">
              MCP Settings
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
