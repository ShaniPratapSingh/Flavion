import { Suspense } from 'react';
import { ExploreView } from '@/components/explore-view';

export default function RestaurantsPage() {
  return (
    <Suspense
      fallback={<div className="p-8 text-sm text-[var(--ink-muted)]">Loading Restaurants…</div>}
    >
      <ExploreView title="All restaurants" />
    </Suspense>
  );
}
