'use client';

import { CITIES, CUISINES, DIET_TYPES, type RestaurantDto } from '@twiggy/shared';
import { RotateCcw, Search, SlidersHorizontal, Store } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { RestaurantCard } from '@/components/restaurant-card';
import { EmptyState, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDietLabel } from '@/lib/format';

export function ExploreView({ title = 'Explore restaurants' }: { title?: string }) {
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [city, setCity] = useState(searchParams.get('city') ?? '');
  const [cuisine, setCuisine] = useState(searchParams.get('cuisine') ?? '');
  const [diet, setDiet] = useState(searchParams.get('diet') ?? '');
  const [minRating, setMinRating] = useState(searchParams.get('minRating') ?? '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') ?? '');
  const [openOnly, setOpenOnly] = useState(true);
  const [sort, setSort] = useState('rating_desc');
  const [restaurants, setRestaurants] = useState<RestaurantDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasActiveFilters = Boolean(
    search.trim() || city || cuisine || diet || minRating || maxPrice || !openOnly,
  );

  function resetFilters() {
    setSearch('');
    setCity('');
    setCuisine('');
    setDiet('');
    setMinRating('');
    setMaxPrice('');
    setOpenOnly(true);
    setSort('rating_desc');
  }

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set('search', search.trim());
        if (city) params.set('city', city);
        if (cuisine) params.set('cuisine', cuisine);
        if (diet) params.set('diet', diet);
        if (minRating) params.set('minRating', minRating);
        if (maxPrice) params.set('maxPrice', maxPrice);
        if (openOnly) params.set('openOnly', 'true');
        if (sort) params.set('sort', sort);
        params.set('limit', '60');
        const res = await api.restaurants(params);
        if (!controller.signal.aborted) {
          setRestaurants(res.restaurants);
          setTotal(res.total);
        }
      } catch {
        if (!controller.signal.aborted) {
          setErrorMsg('Failed to load restaurants from the server.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    const timer = setTimeout(() => void load(), 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, city, cuisine, diet, minRating, maxPrice, openOnly, sort]);

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-[var(--font-fraunces)] text-2xl font-semibold tracking-tight sm:text-3xl">
              {title}
            </h1>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              {loading ? 'Searching live database…' : `${total} restaurants matching your filters`}
            </p>
          </div>
          <Link
            href="/genie"
            className="focus-ring inline-flex min-h-[38px] items-center rounded-xl border border-[var(--brand)] bg-[var(--brand-soft)] px-3.5 text-xs font-semibold text-[var(--brand)] transition hover:bg-[var(--brand)] hover:text-white"
          >
            Ask Flavion Genie
          </Link>
        </div>

        {/* Search & Filters */}
        <section
          aria-label="Restaurant filters"
          className="mt-5 space-y-3 rounded-2xl border border-[var(--border)] bg-white p-4 shadow-[var(--shadow-soft)]"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-subtle)]"
                aria-hidden="true"
              />
              <label htmlFor="explore-search" className="sr-only">
                Search restaurants or dishes
              </label>
              <input
                id="explore-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search restaurants, dishes, cuisines…"
                className="focus-ring min-h-[42px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] py-2 pr-3 pl-9 text-sm placeholder:text-[var(--ink-subtle)]"
              />
            </div>

            <select
              aria-label="Filter by city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="focus-ring min-h-[42px] rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 py-2 text-sm"
            >
              <option value="">All cities</option>
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort restaurants"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="focus-ring min-h-[42px] rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 py-2 text-sm"
            >
              <option value="rating_desc">Top rated</option>
              <option value="eta_asc">Fastest ETA</option>
              <option value="price_band_asc">Lowest price band</option>
              <option value="name_asc">Name A–Z</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink-muted)]">
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Filters:
            </span>
            <select
              aria-label="Dietary compatibility"
              value={diet}
              onChange={(e) => setDiet(e.target.value)}
              className="focus-ring min-h-[34px] rounded-lg border border-[var(--border-control)] bg-[var(--surface)] px-2.5 py-1.5"
            >
              <option value="">Any diet</option>
              {DIET_TYPES.map((d) => (
                <option key={d} value={d}>
                  {formatDietLabel(d)} options
                </option>
              ))}
            </select>

            <select
              aria-label="Minimum rating"
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
              className="focus-ring min-h-[34px] rounded-lg border border-[var(--border-control)] bg-[var(--surface)] px-2.5 py-1.5"
            >
              <option value="">Any rating</option>
              <option value="3.5">3.5+ ★</option>
              <option value="4.0">4.0+ ★</option>
              <option value="4.5">4.5+ ★</option>
            </select>

            <select
              aria-label="Max dish price"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="focus-ring min-h-[34px] rounded-lg border border-[var(--border-control)] bg-[var(--surface)] px-2.5 py-1.5"
            >
              <option value="">Any price</option>
              <option value="200">Dishes ≤ ₹200</option>
              <option value="300">Dishes ≤ ₹300</option>
              <option value="400">Dishes ≤ ₹400</option>
            </select>

            <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--surface)] px-2.5 py-1.5 font-medium">
              <input
                type="checkbox"
                checked={openOnly}
                onChange={(e) => setOpenOnly(e.target.checked)}
                className="accent-[var(--brand)]"
              />
              Open now
            </label>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="focus-ring inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-[var(--brand)] hover:bg-[var(--brand-soft)]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>

          {/* Cuisine Pills */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setCuisine('')}
              className={`focus-ring min-h-[32px] rounded-full border px-3 py-1 text-xs font-medium transition ${
                cuisine === ''
                  ? 'border-[var(--ink)] bg-[var(--ink)] text-white'
                  : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--ink)] hover:text-[var(--ink)]'
              }`}
            >
              All cuisines
            </button>
            {CUISINES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCuisine(c === cuisine ? '' : c)}
                className={`focus-ring min-h-[32px] rounded-full border px-3 py-1 text-xs font-medium transition ${
                  cuisine === c
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)] font-semibold text-[var(--brand)]'
                    : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--brand)] hover:text-[var(--brand)]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </section>

        {/* Results */}
        {errorMsg ? (
          <div
            role="alert"
            className="mt-6 rounded-2xl border border-red-200 bg-[var(--danger-soft)] p-6 text-sm font-medium text-[var(--danger)]"
          >
            {errorMsg}
          </div>
        ) : loading ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-64 w-full" />
            ))}
          </div>
        ) : restaurants.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              icon={<Store className="h-6 w-6" aria-hidden="true" />}
              title="No matching restaurants found"
              description="Some cuisines (such as Biryani) aren't available in every city. Try clearing a filter or switching cities."
              action={
                <button
                  type="button"
                  onClick={resetFilters}
                  className="focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear all filters
                </button>
              }
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {restaurants.map((r, idx) => (
              <RestaurantCard
                key={r.id}
                restaurant={r}
                priority={idx < 2}
                className={idx >= 4 ? 'cv-auto-card' : ''}
              />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
