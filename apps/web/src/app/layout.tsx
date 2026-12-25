import type { Metadata, Viewport } from 'next';
import { Fraunces, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { AppProviders } from '@/components/providers';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap',
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://flavion.app';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#faf7f2',
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'FLAVION — Taste Meets Intelligence | AI Food Commerce',
    template: '%s | FLAVION',
  },
  description:
    'Discover amazing food, personalize every order with Flavion Genie, and rely on server-enforced dietary safety, allergen protection, and MCP-native ordering.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: '/',
    siteName: 'FLAVION',
    title: 'FLAVION — Taste Meets Intelligence',
    description:
      'AI-powered Indian food commerce with server-enforced dietary safety, allergen protection, and Flavion Genie over MCP.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FLAVION — Taste Meets Intelligence',
    description:
      'Order smarter with Flavion Genie: real kitchens, allergen-safe enforcement, and transparent confirmation previews.',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${fraunces.variable}`}>
      <body className="min-h-screen bg-[var(--surface)] text-[var(--ink)] antialiased">
        <a href="#main-content" className="sr-only sr-only-skip">
          Skip to main content
        </a>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
