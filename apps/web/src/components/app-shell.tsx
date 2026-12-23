'use client';

import {
  Compass,
  LogOut,
  Menu,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  User,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { formatAllergenLabel, formatDietLabel, formatInr } from '@/lib/format';
import { CartPanel } from './cart-panel';
import { useApp } from './providers';
import { BrandLogo } from './ui';

const NAV_ITEMS = [
  { href: '/genie', label: 'Genie', icon: Sparkles },
  { href: '/explore', label: 'Explore', icon: Compass },
  { href: '/restaurants', label: 'Restaurants', icon: Store },
  { href: '/orders', label: 'My Orders', icon: Package },
  { href: '/preferences', label: 'Saved Preferences', icon: SlidersHorizontal },
  { href: '/profile', label: 'Profile', icon: User },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const;

export function AppShell({
  children,
  showCart = true,
}: {
  children: ReactNode;
  showCart?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, cart, logout, cartDrawerOpen, setCartDrawerOpen } = useApp();
  const [navOpen, setNavOpen] = useState(false);

  const isActive = (href: string) => {
    if (href === '/restaurants') return pathname.startsWith('/restaurants');
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  async function handleLogout() {
    await logout();
    router.push('/');
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[var(--surface-elevated)]">
      <div>
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <Link href="/" className="focus-ring rounded-lg" onClick={() => setNavOpen(false)}>
            <BrandLogo />
          </Link>
          <button
            type="button"
            onClick={() => setNavOpen(false)}
            aria-label="Close navigation menu"
            className="focus-ring rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="space-y-1 p-3">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setNavOpen(false)}
                className={`focus-ring flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-[var(--brand-soft)] font-semibold text-[var(--brand)]'
                    : 'text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[var(--border)] p-4">
        {user ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-emerald-200 bg-[var(--safe-soft)] px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--safe)]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{formatDietLabel(user.diet)}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-emerald-800/80">
                {user.allergens.length > 0
                  ? `No ${user.allergens.map(formatAllergenLabel).join(', ')}`
                  : 'No allergens recorded'}
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--ink)]">{user.name}</p>
                <p className="truncate text-[11px] text-[var(--ink-subtle)]">{user.defaultCity}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label="Sign out"
                title="Sign out"
                className="focus-ring rounded-lg p-2 text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--danger)]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <Link
              href="/login"
              className="focus-ring block w-full rounded-xl bg-[var(--brand)] px-4 py-2 text-center text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="focus-ring block w-full rounded-xl border border-[var(--border)] px-4 py-2 text-center text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-soft)]"
            >
              Create account
            </Link>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[var(--surface)] lg:h-screen lg:flex-row lg:overflow-hidden">
      {/* Mobile sticky top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-elevated)]/95 px-4 py-3 backdrop-blur-sm lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setNavOpen(true)}
            aria-label="Open navigation menu"
            className="focus-ring rounded-lg p-1.5 text-[var(--ink)] hover:bg-[var(--surface-soft)]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/" className="focus-ring rounded-lg">
            <BrandLogo compact />
          </Link>
          <span className="text-sm font-bold tracking-tight">
            Twiggy <span className="text-[var(--brand)]">Genie</span>
          </span>
        </div>
        {showCart && (
          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            <span className="tabular-nums">{cart?.itemCount ?? 0}</span>
            {cart && cart.total > 0 && (
              <span className="text-[var(--ink-muted)] tabular-nums">
                · {formatInr(cart.total)}
              </span>
            )}
          </button>
        )}
      </header>

      {/* Mobile slide-over nav drawer */}
      {navOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full w-72 max-w-[82vw] border-r border-[var(--border)] shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop Left Sidebar */}
      <aside className="hidden h-full w-60 shrink-0 border-r border-[var(--border)] lg:block xl:w-64">
        {sidebarContent}
      </aside>

      {/* Centre Main Content */}
      <main
        id="main-content"
        className="flex min-w-0 flex-1 flex-col lg:h-full lg:overflow-y-auto"
      >
        {children}
      </main>

      {/* Desktop Right Live Cart Panel */}
      {showCart && (
        <aside className="hidden h-full w-80 shrink-0 border-l border-[var(--border)] xl:block xl:w-[340px]">
          <CartPanel />
        </aside>
      )}

      {/* Tablet/Mobile Collapsible Cart Drawer */}
      {showCart && cartDrawerOpen && (
        <div className="fixed inset-0 z-40 flex justify-end xl:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setCartDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex h-full w-96 max-w-[92vw] flex-col border-l border-[var(--border)] bg-[var(--surface-elevated)] shadow-2xl">
            <div className="flex justify-end border-b border-[var(--border)] px-3 py-2">
              <button
                type="button"
                onClick={() => setCartDrawerOpen(false)}
                aria-label="Close cart drawer"
                className="focus-ring rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <CartPanel onCloseDrawer={() => setCartDrawerOpen(false)} />
            </div>
          </aside>
        </div>
      )}

      {/* Floating cart button on lg (between lg and xl where right panel hides) */}
      {showCart && !cartDrawerOpen && (
        <button
          type="button"
          onClick={() => setCartDrawerOpen(true)}
          className="focus-ring fixed right-5 bottom-5 hidden items-center gap-2 rounded-full bg-[var(--ink)] px-4 py-2.5 text-sm font-semibold text-white shadow-lg hover:bg-[var(--brand)] lg:inline-flex xl:hidden"
        >
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          <span>Cart ({cart?.itemCount ?? 0})</span>
          {cart && cart.total > 0 && <span className="tabular-nums">· {formatInr(cart.total)}</span>}
        </button>
      )}
    </div>
  );
}
