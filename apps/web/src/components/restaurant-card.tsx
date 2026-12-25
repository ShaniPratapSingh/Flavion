import type { RestaurantDto } from '@twiggy/shared';
import { Clock, Star } from 'lucide-react';
import Link from 'next/link';
import { priceBandLabel } from '@/lib/format';
import { CuisineImage } from './ui';

export function RestaurantCard({
  restaurant: r,
  priority = false,
  className = '',
}: {
  restaurant: RestaurantDto;
  priority?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={`/restaurants/${r.id}`}
      className={`focus-ring group flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-white transition duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-card)] ${className}`}
    >
      <div className="relative">
        <CuisineImage
          cuisine={r.cuisine}
          alt={`${r.name} — ${r.cuisine} kitchen in ${r.city}`}
          priority={priority}
          fetchPriority={priority ? 'high' : undefined}
          className={`aspect-[16/10] w-full ${r.isOpen ? '' : 'grayscale opacity-75'}`}
        />
        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          {r.isOpen ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--safe)] shadow-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--safe)]" aria-hidden="true" />
              Open
            </span>
          ) : (
            <span className="rounded-full bg-[var(--ink)]/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-xs">
              Closed
            </span>
          )}
        </div>
        <span className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-lg bg-white/95 px-2 py-0.5 text-xs font-bold text-emerald-900 shadow-xs tabular-nums">
          <Star className="h-3 w-3 fill-current" aria-hidden="true" />
          {r.rating.toFixed(1)}
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-[var(--ink)] transition-colors group-hover:text-[var(--brand)]">
              {r.name}
            </h3>
            <span className="shrink-0 rounded bg-[var(--surface-soft)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-subtle)]">
              {r.id}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            {r.cuisine} · {r.city} · {priceBandLabel(r.priceBand)}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2.5 text-xs text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1 font-medium text-[var(--ink)]">
            <Clock className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            {r.eta ? r.eta.label : r.openHours}
          </span>
          <span className="tabular-nums">{r.openHours}</span>
        </div>
      </div>
    </Link>
  );
}
