'use client';

import { MotionConfig } from 'framer-motion';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { CartDto, UserProfileDto } from '@twiggy/shared';
import { api, ApiClientError } from '@/lib/api';

interface ToastItem {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
}

interface AppContextValue {
  user: UserProfileDto | null;
  authLoading: boolean;
  cart: CartDto | null;
  cartLoading: boolean;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  refreshUser: () => Promise<UserProfileDto | null>;
  refreshCart: () => Promise<CartDto | null>;
  addToCart: (dishId: string, quantity?: number) => Promise<boolean>;
  updateCartItem: (dishId: string, quantity: number) => Promise<boolean>;
  removeCartItem: (dishId: string) => Promise<boolean>;
  clearCart: () => Promise<boolean>;
  logout: () => Promise<void>;
  notify: (message: string, kind?: ToastItem['kind']) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfileDto | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cart, setCart] = useState<CartDto | null>(null);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((message: string, kind: ToastItem['kind'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, kind, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const refreshCart = useCallback(async () => {
    try {
      setCartLoading(true);
      const { cart: next } = await api.getCart();
      setCart(next);
      return next;
    } catch {
      return null;
    } finally {
      setCartLoading(false);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const { user: profile } = await api.me();
      setUser(profile);
      await refreshCart();
      return profile;
    } catch {
      setUser(null);
      setCart(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, [refreshCart]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const handleCartError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiClientError) {
        notify(err.message, 'error');
      } else {
        notify('Could not update cart. Please try again.', 'error');
      }
    },
    [notify],
  );

  const addToCart = useCallback(
    async (dishId: string, quantity = 1) => {
      if (!user) {
        notify('Please sign in to add items to your cart.', 'info');
        return false;
      }
      try {
        const { cart: next } = await api.addToCart({ dishId, quantity });
        setCart(next);
        notify('Added to cart', 'success');
        return true;
      } catch (err) {
        handleCartError(err);
        return false;
      }
    },
    [user, notify, handleCartError],
  );

  const updateCartItem = useCallback(
    async (dishId: string, quantity: number) => {
      try {
        const { cart: next } = await api.updateCartItem(dishId, quantity);
        setCart(next);
        return true;
      } catch (err) {
        handleCartError(err);
        return false;
      }
    },
    [handleCartError],
  );

  const removeCartItem = useCallback(
    async (dishId: string) => {
      try {
        const { cart: next } = await api.removeCartItem(dishId);
        setCart(next);
        notify('Item removed from cart', 'info');
        return true;
      } catch (err) {
        handleCartError(err);
        return false;
      }
    },
    [handleCartError, notify],
  );

  const clearCart = useCallback(async () => {
    try {
      const { cart: next } = await api.clearCart();
      setCart(next);
      notify('Cart cleared', 'info');
      return true;
    } catch (err) {
      handleCartError(err);
      return false;
    }
  }, [handleCartError, notify]);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
      setCart(null);
      notify('Signed out', 'info');
    }
  }, [notify]);

  const contextValue = useMemo<AppContextValue>(
    () => ({
      user,
      authLoading,
      cart,
      cartLoading,
      cartDrawerOpen,
      setCartDrawerOpen,
      refreshUser,
      refreshCart,
      addToCart,
      updateCartItem,
      removeCartItem,
      clearCart,
      logout,
      notify,
    }),
    [
      user,
      authLoading,
      cart,
      cartLoading,
      cartDrawerOpen,
      refreshUser,
      refreshCart,
      addToCart,
      updateCartItem,
      removeCartItem,
      clearCart,
      logout,
      notify,
    ],
  );

  return (
    <MotionConfig reducedMotion="user">
      <AppContext.Provider value={contextValue}>
        {children}
        {/* Accessible toast notifications — bottom-center on desktop, above bottom nav on mobile */}
        <div
          aria-live="polite"
          aria-atomic="false"
          className="pointer-events-none fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col items-center gap-2 lg:bottom-5"
        >
          {toasts.map((t) => {
            const isErr = t.kind === 'error';
            const isOk = t.kind === 'success';
            return (
              <div
                key={t.id}
                role={isErr ? 'alert' : 'status'}
                className={`pointer-events-auto flex w-full items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm font-medium shadow-[var(--shadow-elevated)] ${
                  isErr
                    ? 'border-red-200 bg-[var(--danger-soft)] text-[var(--danger)]'
                    : isOk
                      ? 'border-emerald-200 bg-[var(--safe-soft)] text-[var(--safe)]'
                      : 'border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--ink)]'
                }`}
              >
                {isErr ? (
                  <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : isOk ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Info className="h-4 w-4 shrink-0 text-[var(--brand)]" aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1 leading-snug">{t.message}</span>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  aria-label="Dismiss notification"
                  className="focus-ring shrink-0 rounded-md p-1 opacity-75 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </AppContext.Provider>
    </MotionConfig>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProviders');
  }
  return ctx;
}
