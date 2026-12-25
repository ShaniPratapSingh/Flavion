'use client';

import type { DishDto, RestaurantDto } from '@twiggy/shared';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Info,
  Plus,
  Search,
  ShieldAlert,
  Star,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useApp } from '@/components/providers';
import { CuisineImage, EmptyState, Skeleton, SpiceMeter, VegTypeBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { formatAllergenLabel, formatInr, priceBandLabel } from '@/lib/format';

export default function RestaurantDetailPage() {
  const params = useParams<{ id: string }>();
  const restaurantId = params.id;
  const { addToCart } = useApp();
  const [restaurant, setRestaurant] = useState<RestaurantDto | null>(null);
  const [dishes, setDishes] = useState<DishDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [vegType, setVegType] = useState('');
  const [jainOnly, setJainOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState('');
  const [addingId, setAddingId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const q = new URLSearchParams();
        if (search.trim()) q.set('search', search.trim());
        if (vegType) q.set('vegType', vegType);
        if (jainOnly) q.set('jainOnly', 'true');
        if (maxPrice) q.set('maxPrice', maxPrice);
        const res = await api.restaurantMenu(restaurantId, q);
        if (!controller.signal.aborted) {
          setRestaurant(res.restaurant);
          setDishes(res.dishes);
        }
      } catch {
        if (!controller.signal.aborted) {
          setErrorMsg(`Restaurant '${restaurantId}' could not be loaded.`);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    const timer = setTimeout(() => void load(), 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [restaurantId, search, vegType, jainOnly, maxPrice]);

  async function handleAdd(dishId: string) {
    setAddingId(dishId);
    try {
      await addToCart(dishId, 1);
    } finally {
      setAddingId(null);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-7">
        <Link
          href="/explore"
          className="focus-ring inline-flex min-h-[34px] items-center gap-1.5 rounded-lg text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--brand)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to restaurants
        </Link>

        {errorMsg ? (
          <div
            role="alert"
            className="mt-5 rounded-2xl border border-red-200 bg-[var(--danger-soft)] p-6 text-sm font-medium text-[var(--danger)]"
          >
            {errorMsg}
          </div>
        ) : loading && !restaurant ? (
          <div className="mt-5 space-y-4">
            <Skeleton className="h-56 w-full" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton className="h-36 w-full" />
              <Skeleton className="h-36 w-full" />
            </div>
          </div>
        ) : restaurant ? (
          <>
            {/* Restaurant Banner */}
            <header className="mt-3 overflow-hidden rounded-3xl border border-[var(--border)] bg-white shadow-[var(--shadow-soft)]">
              <div className="relative">
                <CuisineImage
                  cuisine={restaurant.cuisine}
                  alt={`${restaurant.name} — ${restaurant.cuisine}`}
                  sizes="(max-width: 1024px) 100vw, 900px"
                  priority
                  fetchPriority="high"
                  className={`aspect-[21/7] min-h-[160px] w-full ${restaurant.isOpen ? '' : 'grayscale opacity-75'}`}
                />
                {!restaurant.isOpen && (
                  <span className="absolute top-4 left-4 rounded-full bg-[var(--danger)] px-3 py-1 text-xs font-semibold text-white shadow-sm">
                    Currently Closed — Ordering Disabled
                  </span>
                )}
              </div>
              <div className="p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="font-[var(--font-fraunces)] text-2xl font-semibold sm:text-3xl">
                        {restaurant.name}
                      </h1>
                      <span className="rounded bg-[var(--surface-soft)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--ink-subtle)]">
                        {restaurant.id}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[var(--ink-muted)]">
                      {restaurant.cuisine} · {restaurant.city} ·{' '}
                      {priceBandLabel(restaurant.priceBand)}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-1.5 text-sm font-bold text-emerald-900 tabular-nums">
                    <Star className="h-4 w-4 fill-current" aria-hidden="true" />
                    {restaurant.rating.toFixed(1)}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-[var(--ink-muted)]">
                  {restaurant.eta && (
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink)]">
                      <Clock className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                      {restaurant.eta.label}
                    </span>
                  )}
                  <span className="tabular-nums">Hours: {restaurant.openHours}</span>
                </div>

                {/* Safe escaped vendor text — NEVER executed as HTML or instructions */}
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs text-[var(--ink-muted)]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-subtle)]" aria-hidden="true" />
                  <p>
                    <span className="font-semibold text-[var(--ink)]">Vendor note: </span>
                    {restaurant.description}
                  </p>
                </div>
              </div>
            </header>

            {!restaurant.isOpen && (
              <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-[var(--warn-soft)] px-4 py-3 text-xs font-medium text-[var(--warn)]">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                This kitchen is closed right now. Menu items are shown for browsing only.
              </div>
            )}

            {/* Menu Filters */}
            <div className="mt-6 flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--border)] bg-white p-3.5 shadow-[var(--shadow-soft)]">
              <div className="relative min-w-[180px] flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-subtle)]"
                  aria-hidden="true"
                />
                <label htmlFor="menu-search" className="sr-only">
                  Search menu
                </label>
                <input
                  id="menu-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search dishes…"
                  className="focus-ring min-h-[38px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] py-1.5 pr-3 pl-8 text-sm placeholder:text-[var(--ink-subtle)]"
                />
              </div>

              <select
                aria-label="Filter by dish type"
                value={vegType}
                onChange={(e) => setVegType(e.target.value)}
                className="focus-ring min-h-[38px] rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 py-1.5 text-xs"
              >
                <option value="">All types</option>
                <option value="veg">Veg only</option>
                <option value="egg">Egg only</option>
                <option value="nonveg">Non-Veg only</option>
              </select>

              <select
                aria-label="Max price"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="focus-ring min-h-[38px] rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 py-1.5 text-xs"
              >
                <option value="">Any price</option>
                <option value="200">≤ ₹200</option>
                <option value="300">≤ ₹300</option>
                <option value="400">≤ ₹400</option>
              </select>

              <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={jainOnly}
                  onChange={(e) => setJainOnly(e.target.checked)}
                  className="accent-[var(--safe)]"
                />
                Jain only
              </label>
            </div>

            {/* Dish List */}
            <section className="mt-5 space-y-3" aria-label="Menu items">
              <h2 className="text-sm font-bold text-[var(--ink-muted)]">
                Menu ({dishes.length} dish{dishes.length === 1 ? '' : 'es'})
              </h2>

              {dishes.length === 0 ? (
                <EmptyState
                  icon={<Search className="h-5 w-5" aria-hidden="true" />}
                  title="No dishes match these filters"
                  description="Try clearing your search or switching dish type filters."
                />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {dishes.map((dish, idx) => {
                    const blocked = dish.compatibility && !dish.compatibility.allowed;
                    return (
                      <article
                        key={dish.id}
                        className={`flex flex-col justify-between rounded-2xl border bg-white p-4 transition ${
                          idx >= 6 ? 'cv-auto-card' : ''
                        } ${
                          blocked
                            ? 'border-amber-300 bg-amber-50/35'
                            : 'border-[var(--border)] hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-soft)]'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-[var(--ink)]">
                                {dish.name}
                              </h3>
                              <p className="mt-0.5 font-mono text-[11px] text-[var(--ink-subtle)]">
                                {dish.id} · {dish.prepMinutes}m prep
                              </p>
                            </div>
                            <span className="shrink-0 text-sm font-bold tabular-nums">
                              {formatInr(dish.price)}
                            </span>
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            <VegTypeBadge
                              vegType={dish.vegType}
                              jainFriendly={dish.jainFriendly}
                            />
                            <SpiceMeter level={dish.spiceLevel} />
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--ink-muted)] tabular-nums">
                              <Star className="h-3 w-3 fill-amber-500 text-amber-500" aria-hidden="true" />
                              {dish.rating.toFixed(1)}
                            </span>
                          </div>

                          {dish.allergens.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {dish.allergens.map((a) => (
                                <span
                                  key={a}
                                  className="rounded-md bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-muted)]"
                                >
                                  Contains: {formatAllergenLabel(a)}
                                </span>
                              ))}
                            </div>
                          )}

                          {blocked && (
                            <p className="mt-2 flex items-start gap-1 text-xs font-medium text-[var(--danger)]">
                              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{dish.compatibility!.reasons[0]}</span>
                            </p>
                          )}
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3">
                          <span className="text-xs text-[var(--ink-muted)]">
                            {dish.eta ? dish.eta.label : `${dish.prepMinutes}m prep`}
                          </span>
                          <button
                            type="button"
                            disabled={!restaurant.isOpen || addingId === dish.id}
                            onClick={() => void handleAdd(dish.id)}
                            className={`focus-ring inline-flex min-h-[36px] items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                              blocked
                                ? 'border border-red-300 bg-[var(--danger-soft)] text-[var(--danger)]'
                                : 'bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)]'
                            }`}
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            {addingId === dish.id ? 'Adding…' : blocked ? 'Restricted' : 'Add'}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
