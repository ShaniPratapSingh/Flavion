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
  { href: '/genie', label: 'Flavion Genie', short: 'Genie', icon: Sparkles },
  { href: '/explore', label: 'Explore', short: 'Explore', icon: Compass },
  { href: '/restaurants', label: 'Restaurants', short: 'Kitchens', icon: Store },
  { href: '/orders', label: 'My Orders', short: 'Orders', icon: Package },
  { href: '/preferences', label: 'Safety & Diet', short: 'Safety', icon: SlidersHorizontal },
  { href: '/profile', label: 'Profile', short: 'Profile', icon: User },
  { href: '/settings', label: 'MCP Settings', short: 'Settings', icon: Settings },
] as const;

export function AppShell({
  children,
  showCart = true,
  hideMobileBottomNav = false,
}: {
  children: ReactNode;
  showCart?: boolean;
  hideMobileBottomNav?: boolean;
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
            className="focus-ring flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="space-y-1 p-3">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                onClick={() => setNavOpen(false)}
                className={`focus-ring flex min-h-[42px] items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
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
            <Link
              href="/preferences"
              onClick={() => setNavOpen(false)}
              className="focus-ring block rounded-xl border border-emerald-200 bg-[var(--safe-soft)] px-3 py-2.5 transition hover:border-emerald-300"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--safe)]">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{formatDietLabel(user.diet)} active</span>
              </div>
              <p className="mt-0.5 text-[11px] text-emerald-900">
                {user.allergens.length > 0
                  ? `Blocking ${user.allergens.map(formatAllergenLabel).join(', ')}`
                  : 'No allergens recorded'}
              </p>
            </Link>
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
                className="focus-ring flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <Link
              href="/login"
              className="focus-ring flex min-h-[40px] w-full items-center justify-center rounded-xl bg-[var(--brand)] px-4 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="focus-ring flex min-h-[40px] w-full items-center justify-center rounded-xl border border-[var(--border-control)] px-4 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-soft)]"
            >
              Create account
            </Link>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[var(--surface)] lg:h-[100dvh] lg:flex-row lg:overflow-hidden">
      {/* Mobile sticky top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-elevated)]/95 px-4 py-2.5 backdrop-blur-sm lg:hidden">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setNavOpen(true)}
            aria-label="Open navigation menu"
            className="focus-ring flex h-10 w-10 items-center justify-center rounded-xl text-[var(--ink)] hover:bg-[var(--surface-soft)]"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <Link href="/" className="focus-ring flex items-center gap-2 rounded-lg">
            <BrandLogo compact />
            <span className="text-sm font-bold tracking-[0.06em] uppercase text-[var(--ink)]">
              Flavion
            </span>
          </Link>
        </div>
        {showCart && (
          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            aria-label={`Open cart, ${cart?.itemCount ?? 0} items`}
            className="focus-ring inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border-control)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ink)]"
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
            className="fixed inset-0 bg-black/45"
            onClick={() => setNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full w-72 max-w-[82vw] border-r border-[var(--border)] shadow-[var(--shadow-elevated)]">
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
        tabIndex={-1}
        className={`flex min-w-0 flex-1 flex-col outline-none lg:h-full lg:overflow-y-auto ${
          hideMobileBottomNav ? '' : 'pb-18 lg:pb-0'
        }`}
      >
        {children}
      </main>

      {/* Desktop Right Live Cart Panel */}
      {showCart && (
        <aside className="hidden h-full w-80 shrink-0 border-l border-[var(--border)] xl:block xl:w-[344px]">
          <CartPanel />
        </aside>
      )}

      {/* Tablet/Mobile Collapsible Cart Drawer */}
      {showCart && cartDrawerOpen && (
        <div className="fixed inset-0 z-40 flex justify-end xl:hidden">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setCartDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex h-full w-96 max-w-[92vw] flex-col border-l border-[var(--border)] bg-[var(--surface-elevated)] shadow-[var(--shadow-elevated)]">
            <div className="flex justify-end border-b border-[var(--border)] px-3 py-2">
              <button
                type="button"
                onClick={() => setCartDrawerOpen(false)}
                aria-label="Close cart drawer"
                className="focus-ring flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <CartPanel onCloseDrawer={() => setCartDrawerOpen(false)} />
            </div>
          </aside>
        </div>
      )}

      {/* Floating cart button between lg and xl where right panel hides */}
      {showCart && !cartDrawerOpen && (
        <button
          type="button"
          onClick={() => setCartDrawerOpen(true)}
          className="focus-ring fixed right-5 bottom-5 hidden min-h-[46px] items-center gap-2 rounded-full bg-[var(--ink)] px-4 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-elevated)] transition hover:bg-[var(--brand)] lg:inline-flex xl:hidden"
        >
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          <span>Cart ({cart?.itemCount ?? 0})</span>
          {cart && cart.total > 0 && <span className="tabular-nums">· {formatInr(cart.total)}</span>}
        </button>
      )}

      {/* Mobile Bottom Navigation Bar */}
      {!hideMobileBottomNav && (
        <nav
          aria-label="Mobile quick navigation"
          className="pb-safe fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--border)] bg-[var(--surface-elevated)]/95 px-2 pt-1 backdrop-blur-md lg:hidden"
        >
          {[
            { href: '/genie', label: 'Genie', icon: Sparkles },
            { href: '/explore', label: 'Explore', icon: Compass },
            { href: '/orders', label: 'Orders', icon: Package },
            { href: '/profile', label: 'Profile', icon: User },
          ].map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`focus-ring flex min-h-[48px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[11px] font-medium transition ${
                  active ? 'font-semibold text-[var(--brand)]' : 'text-[var(--ink-muted)]'
                }`}
              >
                <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
          {showCart && (
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="focus-ring relative flex min-h-[48px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[11px] font-medium text-[var(--ink-muted)]"
            >
              <ShoppingBag className="h-4.5 w-4.5 text-[var(--brand)]" aria-hidden="true" />
              <span>Cart</span>
              {cart && cart.itemCount > 0 && (
                <span className="absolute top-1 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--brand)] px-1 text-[10px] font-bold text-white tabular-nums">
                  {cart.itemCount}
                </span>
              )}
            </button>
          )}
        </nav>
      )}
    </div>
  );
}
