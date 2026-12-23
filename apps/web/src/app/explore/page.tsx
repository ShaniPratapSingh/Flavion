import { Suspense } from 'react';
import { ExploreView } from '@/components/explore-view';

export default function ExplorePage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-[var(--ink-muted)]">Loading Explore…</div>}>
      <ExploreView title="Explore cuisines & kitchens" />
    </Suspense>
  );
}
