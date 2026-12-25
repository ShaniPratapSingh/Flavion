import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Flavion Genie',
  description: 'Order food conversationally with Flavion Genie backed by real MCP tools.',
  robots: { index: false, follow: false },
};

export default function GenieLayout({ children }: { children: ReactNode }) {
  return children;
}
