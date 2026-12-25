'use client';

import { motion } from 'framer-motion';
import { ArrowRight, Menu, ShoppingBag, Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useApp } from './providers';
import { BrandLogo, Button } from './ui';

const QUICK_PROMPTS = [
  'Something spicy under ₹300',
  'Jain-friendly lunch',
  'High-protein dinner',
  'Vegetarian food without dairy',
  'Something arriving in 30 minutes',
];

export function LandingHeader() {
  const { user, cart } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
        <Link href="/" className="focus-ring shrink-0 rounded-lg">
          <BrandLogo />
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-6 text-sm font-medium text-[var(--ink-muted)] lg:flex"
        >
          <Link href="/explore" className="focus-ring rounded px-1 py-1 hover:text-[var(--ink)]">
            Explore
          </Link>
          <Link
            href="/restaurants"
            className="focus-ring rounded px-1 py-1 hover:text-[var(--ink)]"
          >
            Restaurants
          </Link>
          <a href="#how-it-works" className="focus-ring rounded px-1 py-1 hover:text-[var(--ink)]">
            How it works
          </a>
          <Link href="/genie" className="focus-ring rounded px-1 py-1 hover:text-[var(--ink)]">
            AI ordering
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/explore"
            onClick={() => setMenuOpen(false)}
            aria-label={`Cart, ${cart?.itemCount ?? 0} items`}
            className="focus-ring hidden min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-white px-3 text-xs font-semibold text-[var(--ink)] hover:border-[var(--brand)] sm:inline-flex"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            <span className="tabular-nums">{cart?.itemCount ?? 0}</span>
          </Link>

          {user ? (
            <Link
              href="/profile"
              className="focus-ring hidden min-h-[40px] items-center rounded-xl px-3 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-soft)] sm:inline-flex"
            >
              {user.name.split(' ')[0]}
            </Link>
          ) : (
            <Link
              href="/login"
              className="focus-ring hidden min-h-[40px] items-center rounded-xl px-3 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-soft)] sm:inline-flex"
            >
              Sign in
            </Link>
          )}

          <Link
            href="/genie"
            className="focus-ring hidden min-h-[40px] items-center rounded-xl bg-[var(--ink)] px-4 text-sm font-semibold text-white transition hover:bg-[var(--brand)] sm:inline-flex"
          >
            Order with Genie
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            className="focus-ring flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-white text-[var(--ink)] lg:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile slide-down nav */}
      {menuOpen && (
        <nav
          aria-label="Mobile menu"
          className="border-t border-[var(--border)] bg-white px-5 py-4 lg:hidden"
        >
          <div className="flex flex-col gap-1 text-sm font-medium">
            {[
              { href: '/explore', label: 'Explore' },
              { href: '/restaurants', label: 'Restaurants' },
              { href: '/#how-it-works', label: 'How it works' },
              { href: '/genie', label: 'AI ordering with Genie' },
              { href: user ? '/profile' : '/login', label: user ? 'Profile' : 'Sign in' },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="focus-ring flex min-h-[44px] items-center rounded-xl px-3 text-[var(--ink)] hover:bg-[var(--surface-soft)]"
              >
                {item.label}
              </Link>
            ))}
          </div>
          <Link
            href="/genie"
            onClick={() => setMenuOpen(false)}
            className="focus-ring mt-3 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[var(--brand)] px-4 text-sm font-semibold text-white"
          >
            Order with Genie
          </Link>
        </nav>
      )}
    </header>
  );
}

export function HeroComposer() {
  const router = useRouter();
  const [prompt, setPrompt] = useState('');

  function submitPrompt(value: string) {
    const trimmed = value.trim();
    if (!trimmed) {
      router.push('/genie');
      return;
    }
    router.push(`/genie?prompt=${encodeURIComponent(trimmed)}`);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    submitPrompt(prompt);
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className="mt-7 w-full max-w-2xl"
    >
      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-2 rounded-2xl border border-[var(--border-control)] bg-white p-2 shadow-[var(--shadow-card)] sm:flex-row sm:items-center"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-1.5">
          <Sparkles className="h-5 w-5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
          <label htmlFor="hero-craving-input" className="sr-only">
            Describe what you want to eat
          </label>
          <input
            id="hero-craving-input"
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder='Try "spicy veg under ₹300 in 30 mins, no peanuts"'
            className="w-full min-w-0 bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--ink-subtle)] focus:outline-none sm:text-base"
          />
        </div>
        <Button type="submit" size="md" className="shrink-0">
          <span>Order with Genie</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </form>

      <div className="mt-4 flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => submitPrompt(q)}
            className="focus-ring min-h-[34px] rounded-full border border-[var(--border-strong)] bg-white px-3.5 py-1.5 text-xs font-medium text-[var(--ink-muted)] transition hover:border-[var(--brand)] hover:text-[var(--brand)]"
          >
            {q}
          </button>
        ))}
      </div>
    </motion.div>
  );
}
