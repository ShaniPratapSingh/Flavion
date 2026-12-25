import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Restaurants',
  description: 'Browse verified restaurants, live menus, dietary tags, and estimated delivery times.',
  alternates: { canonical: '/restaurants' },
};

export default function RestaurantsLayout({ children }: { children: ReactNode }) {
  return children;
}
