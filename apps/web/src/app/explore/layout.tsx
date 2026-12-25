import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Explore Kitchens',
  description: 'Discover open kitchens across 6 Indian cities filtered by diet, rating, price, and ETA.',
  alternates: { canonical: '/explore' },
};

export default function ExploreLayout({ children }: { children: ReactNode }) {
  return children;
}
