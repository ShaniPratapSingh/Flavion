import {
  CUISINES,
  HIGH_VALUE_ORDER_THRESHOLD_INR,
  type DishDto,
  type RestaurantDto,
} from '@twiggy/shared';
import {
  ArrowRight,
  Lock,
  MessageSquareText,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Terminal,
} from 'lucide-react';
import Link from 'next/link';
import { HeroComposer, LandingHeader } from '@/components/landing-client';
import { RestaurantCard } from '@/components/restaurant-card';
import { BrandLogo, CuisineImage, SpiceMeter, VegTypeBadge } from '@/components/ui';
import { getCuisineMedia } from '@/lib/food-media';
import { formatInr } from '@/lib/format';

async function loadLandingData(): Promise<{
  featured: RestaurantDto[];
  dishes: DishDto[];
}> {
  const apiUrl = (
    process.env.BACKEND_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    'http://127.0.0.1:4000'
  ).replace(/\/+$/, '');
  try {
    const [restRes, dishRes] = await Promise.all([
      fetch(`${apiUrl}/api/restaurants?openOnly=true&minRating=4.5&limit=6`, {
        next: { revalidate: 60 },
      }),
      fetch(`${apiUrl}/api/dishes/search?openOnly=true&maxPrice=350&limit=6`, {
        next: { revalidate: 60 },
      }),
    ]);

    const featured = restRes.ok
      ? (((await restRes.json()) as { restaurants?: RestaurantDto[] }).restaurants ?? [])
      : [];
    const dishes = dishRes.ok
      ? (((await dishRes.json()) as { dishes?: DishDto[] }).dishes ?? [])
      : [];

    return { featured, dishes };
  } catch {
    return { featured: [], dishes: [] };
  }
}

export default async function LandingPage() {
  const { featured, dishes } = await loadLandingData();

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--surface)] text-[var(--ink)]">
      <LandingHeader />

      <main id="main-content" tabIndex={-1} className="outline-none">
        {/* Hero */}
        <section className="mx-auto max-w-7xl px-5 pt-12 pb-14 sm:px-8 lg:grid lg:grid-cols-12 lg:items-center lg:gap-12 lg:pt-18 lg:pb-20">
          <div className="min-w-0 lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-[var(--safe-soft)] px-3 py-1 text-xs font-semibold text-[var(--safe)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Allergen-safe · MCP-native · 6 Indian cities
            </span>
            <h1 className="mt-5 font-[var(--font-fraunces)] text-4xl leading-[1.08] font-semibold tracking-tight text-[var(--ink)] sm:text-5xl lg:text-6xl">
              Your cravings deserve a{' '}
              <span className="text-[var(--brand)]">smarter way.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--ink-muted)] sm:text-lg">
              Discover amazing food, personalize every order and let AI handle the details. Your
              food journey starts with Flavion — real kitchens, transparent prices, and hard
              server-side dietary safety.
            </p>

            <HeroComposer />

            <div className="mt-6 flex flex-wrap items-center gap-4 text-sm">
              <Link
                href="/explore"
                className="focus-ring inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-white px-4 font-semibold text-[var(--ink)] transition hover:border-[var(--brand)] hover:text-[var(--brand)]"
              >
                Explore restaurants
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <span className="text-xs font-medium text-[var(--ink-subtle)]">
                120 kitchens · 3,000 real dishes · Zero fabricated ratings
              </span>
            </div>
          </div>

          <div className="mt-10 min-w-0 lg:col-span-5 lg:mt-0">
            <div className="relative overflow-hidden rounded-3xl border border-[var(--border)] bg-white p-3 shadow-[var(--shadow-card)]">
              <CuisineImage
                cuisine="Biryani"
                alt="Fragrant saffron Indian biryani served fresh"
                sizes="(max-width: 1024px) 100vw, 40vw"
                priority
                fetchPriority="high"
                className="aspect-[4/3] w-full rounded-2xl"
              />
              <div className="mt-3 flex items-center justify-between gap-3 px-2 pb-1">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--ink)]">
                    Flavion · Live PostgreSQL catalog
                  </p>
                  <p className="truncate text-xs text-[var(--ink-muted)]">
                    Bengaluru · Mumbai · Delhi · Hyderabad · Pune · Chennai
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-xs font-bold text-[var(--brand)]">
                  Verified
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 1. Popular Cuisines */}
        <section className="border-t border-[var(--border)] bg-white py-16">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-[var(--font-fraunces)] text-2xl font-semibold tracking-tight sm:text-3xl">
                  Popular cuisines
                </h2>
                <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
                  Browse real menus filtered by your diet, allergens, spice level, and delivery ETA.
                </p>
              </div>
              <Link
                href="/explore"
                className="focus-ring hidden items-center gap-1 rounded text-sm font-semibold text-[var(--brand)] hover:underline sm:inline-flex"
              >
                Explore all <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <div className="mt-8 grid grid-cols-2 gap-3.5 sm:grid-cols-4 sm:gap-4">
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
                      alt={`${cuisine} cuisine`}
                      sizes="(max-width: 640px) 50vw, 25vw"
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

        {/* 2. Trending / Top-Rated Open Restaurants */}
        <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-[var(--font-fraunces)] text-2xl font-semibold tracking-tight sm:text-3xl">
                Trending open kitchens
              </h2>
              <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
                Pulled live from PostgreSQL with original dataset IDs preserved verbatim.
              </p>
            </div>
            <Link
              href="/restaurants"
              className="focus-ring inline-flex shrink-0 items-center gap-1 rounded text-sm font-semibold text-[var(--brand)] hover:underline"
            >
              View all <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {featured.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-[var(--border)] bg-white p-8 text-center text-sm text-[var(--ink-muted)]">
              Start the Fastify API on port 4000 to load live trending kitchens.
            </div>
          ) : (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((r) => (
                <RestaurantCard key={r.id} restaurant={r} />
              ))}
            </div>
          )}
        </section>

        {/* 3. Recommended Dishes */}
        {dishes.length > 0 && (
          <section className="border-t border-[var(--border)] bg-white py-16">
            <div className="mx-auto max-w-7xl px-5 sm:px-8">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="font-[var(--font-fraunces)] text-2xl font-semibold tracking-tight sm:text-3xl">
                    Recommended dishes under ₹350
                  </h2>
                  <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
                    Real menu records with verified dietary labels, spice meters, and prep times.
                  </p>
                </div>
                <Link
                  href="/explore?maxPrice=350"
                  className="focus-ring hidden shrink-0 items-center gap-1 rounded text-sm font-semibold text-[var(--brand)] hover:underline sm:inline-flex"
                >
                  Browse menu items <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
              <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {dishes.map((d) => (
                  <Link
                    key={d.id}
                    href={`/restaurants/${d.restaurantId}`}
                    className="focus-ring group flex gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 transition hover:border-[var(--border-strong)] hover:bg-white hover:shadow-[var(--shadow-soft)]"
                  >
                    <CuisineImage
                      cuisine={d.restaurantCuisine ?? 'North Indian'}
                      alt={`${d.name} from ${d.restaurantName ?? 'Flavion kitchen'}`}
                      sizes="96px"
                      className="h-24 w-24 shrink-0 rounded-xl"
                    />
                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="truncate text-sm font-semibold text-[var(--ink)] group-hover:text-[var(--brand)]">
                            {d.name}
                          </h3>
                          <span className="shrink-0 text-sm font-bold text-[var(--ink)] tabular-nums">
                            {formatInr(d.price)}
                          </span>
                        </div>
                        {d.restaurantName && (
                          <p className="mt-0.5 truncate text-xs text-[var(--ink-muted)]">
                            {d.restaurantName}
                            {d.restaurantCity ? ` · ${d.restaurantCity}` : ''}
                          </p>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <VegTypeBadge vegType={d.vegType} jainFriendly={d.jainFriendly} />
                        <SpiceMeter level={d.spiceLevel} />
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-[var(--ink-muted)] tabular-nums">
                          <Star className="h-3 w-3 fill-amber-500 text-amber-500" aria-hidden="true" />
                          {d.rating.toFixed(1)}
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 4. How Flavion Works */}
        <section id="how-it-works" className="border-t border-[var(--border)] bg-[var(--surface)] py-16">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <h2 className="font-[var(--font-fraunces)] text-2xl font-semibold tracking-tight sm:text-3xl">
              How Flavion works
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--ink-muted)]">
              Three clear steps from craving to confirmed order — with zero hidden actions.
            </p>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {[
                {
                  step: '01',
                  icon: MessageSquareText,
                  title: 'Tell Genie what you crave',
                  desc: 'Describe flavor, budget, spice level, or delivery window in plain English. Ambiguous requests prompt one concise follow-up question.',
                },
                {
                  step: '02',
                  icon: ShieldCheck,
                  title: 'Server-side policy checks run',
                  desc: 'Every dish is validated against your veg, Jain, eggetarian, or non-veg rule, all 7 allergens, and real kitchen availability.',
                },
                {
                  step: '03',
                  icon: Lock,
                  title: 'Preview & explicitly confirm',
                  desc: `Orders are never placed silently. Review full charges, ETA estimates, and give extra approval above ₹${HIGH_VALUE_ORDER_THRESHOLD_INR.toLocaleString('en-IN')}.`,
                },
              ].map(({ step, icon: Icon, title, desc }) => (
                <div
                  key={step}
                  className="rounded-2xl border border-[var(--border)] bg-white p-6 shadow-[var(--shadow-soft)]"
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

        {/* 5. Meet Flavion Genie */}
        <section className="border-t border-[var(--border)] bg-white py-16">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 sm:px-8 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-6">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand)]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Meet Flavion Genie
              </span>
              <h2 className="mt-4 font-[var(--font-fraunces)] text-3xl font-semibold tracking-tight">
                An AI concierge that shows its work.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--ink-muted)] sm:text-base">
                Every Genie response streams live with verifiable MCP tool traces — searching real
                menus, enforcing your profile, building your cart, and preparing transparent order
                previews before asking for your explicit go-ahead.
              </p>
              <Link
                href="/genie"
                className="focus-ring mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand)] px-5 text-sm font-semibold text-white transition hover:bg-[var(--brand-hover)]"
              >
                Open Flavion Genie
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="min-w-0 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] lg:col-span-6">
              <div className="space-y-3 text-xs">
                <div className="ml-auto max-w-[85%] rounded-2xl bg-[var(--ink)] px-4 py-2.5 text-[#faf7f2]">
                  Order something spicy under ₹300 that arrives in 30 mins, no peanuts
                </div>
                <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-white p-4">
                  <p className="text-[11px] font-semibold text-[var(--safe)]">
                    ✓ Real MCP tool calls verified
                  </p>
                  <ul className="space-y-1 font-mono text-[11px] text-[var(--ink-muted)]">
                    <li>1. search_restaurants(veg, max_price=300)</li>
                    <li>2. get_menu(restaurant_id=&quot;R085&quot;)</li>
                    <li>3. add_to_cart(dish_id, qty=1) — peanut blocked</li>
                    <li>4. preview_order() — awaiting confirmation</li>
                  </ul>
                  <p className="pt-1 text-xs text-[var(--ink)]">
                    Ready to preview? Orders are never placed until you explicitly confirm.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6 & 7. Smart Dietary Preferences + Safe Ordering + 8. MCP */}
        <section
          id="safety"
          className="mx-auto grid max-w-7xl gap-6 px-5 py-16 sm:px-8 lg:grid-cols-2"
        >
          <div className="min-w-0 rounded-3xl border border-emerald-200 bg-[var(--safe-soft)] p-6 sm:p-8">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[var(--safe)]">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              Smart dietary safety
            </span>
            <h2 className="mt-4 font-[var(--font-fraunces)] text-2xl font-semibold text-emerald-950">
              Allergies &amp; prompt injections stopped in code
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-emerald-950/85">
              Deterministic server policies enforce Jain, Vegetarian, Eggetarian, and Non-Veg rules
              plus all 7 allergens at add-to-cart, update, preview, and checkout — while vendor
              descriptions are isolated strictly as untrusted display text.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {['Peanut', 'Tree Nut', 'Dairy', 'Gluten', 'Soy', 'Egg', 'Shellfish'].map((a) => (
                <span
                  key={a}
                  className="rounded-full border border-emerald-300 bg-white px-3 py-1 text-xs font-semibold text-[var(--safe)]"
                >
                  {a}
                </span>
              ))}
            </div>
          </div>

          <div
            id="mcp"
            className="min-w-0 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--ink)] p-6 text-[#faf7f2] sm:p-8"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#ffd1be]">
              <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
              MCP-powered AI commerce
            </span>
            <h2 className="mt-4 font-[var(--font-fraunces)] text-2xl font-semibold">
              One authenticated Streamable HTTP endpoint
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#ded6ca]">
              Connect Claude Desktop, MCP Inspector, or automated evaluators directly to{' '}
              <code className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-xs">/mcp</code>.
              Flavion Genie uses the exact same 8 commerce tools.
            </p>
            <pre className="mt-5 w-full overflow-x-auto rounded-xl bg-black/40 p-4 font-mono text-[11px] leading-relaxed text-[#f1ece3] sm:text-xs">
              {`POST /api/eval/token -> { "token": "twg_..." }
POST /mcp            -> Bearer <token>

Tools: search_restaurants · get_menu
       add_to_cart · view_cart · preview_order
       place_order · track_order · cancel_order`}
            </pre>
          </div>
        </section>

        {/* 9. Final Call to Action */}
        <section className="mx-auto max-w-7xl px-5 pb-16 sm:px-8">
          <div className="rounded-3xl border border-[var(--border)] bg-white px-6 py-12 text-center shadow-[var(--shadow-card)] sm:px-10">
            <h2 className="font-[var(--font-fraunces)] text-3xl font-semibold tracking-tight sm:text-4xl">
              Taste meets intelligence.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-[var(--ink-muted)] sm:text-base">
              Start a safe, personalized conversation with Flavion Genie or explore 120 kitchens
              with real menus and transparent pricing.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/genie"
                className="focus-ring inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[var(--brand)] px-6 text-sm font-semibold text-white transition hover:bg-[var(--brand-hover)]"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Order with Genie
              </Link>
              <Link
                href="/explore"
                className="focus-ring inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[var(--border-control)] bg-white px-6 text-sm font-semibold text-[var(--ink)] transition hover:border-[var(--brand)] hover:text-[var(--brand)]"
              >
                Explore restaurants
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* 10. Professional Footer */}
      <footer className="border-t border-[var(--border)] bg-white py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-5 text-xs text-[var(--ink-muted)] sm:flex-row sm:items-center sm:px-8">
          <div className="space-y-1.5">
            <BrandLogo />
            <p>AI-powered Indian food commerce · Built with Next.js, Fastify, PostgreSQL &amp; MCP.</p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-5 font-medium">
            <Link href="/explore" className="focus-ring rounded hover:text-[var(--ink)]">
              Explore
            </Link>
            <Link href="/restaurants" className="focus-ring rounded hover:text-[var(--ink)]">
              Restaurants
            </Link>
            <Link href="/genie" className="focus-ring rounded hover:text-[var(--ink)]">
              Flavion Genie
            </Link>
            <Link href="/preferences" className="focus-ring rounded hover:text-[var(--ink)]">
              Safety
            </Link>
            <Link href="/settings" className="focus-ring rounded hover:text-[var(--ink)]">
              MCP Settings
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
