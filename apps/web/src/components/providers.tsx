'use client';

import { MotionConfig } from 'framer-motion';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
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

  const notify = useCallback((message: string, kind: ToastItem['kind'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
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

  return (
    <MotionConfig reducedMotion="user">
      <AppContext.Provider
        value={{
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
        }}
      >
        {children}
        {/* Accessible live toast notifications */}
        <div
          aria-live="polite"
          aria-atomic="true"
          className="pointer-events-none fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto max-w-sm rounded-xl border px-4 py-3 text-sm font-medium shadow-lg transition-all ${
                t.kind === 'error'
                  ? 'border-red-200 bg-[var(--danger-soft)] text-[var(--danger)]'
                  : t.kind === 'success'
                    ? 'border-emerald-200 bg-[var(--safe-soft)] text-[var(--safe)]'
                    : 'border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)]'
              }`}
            >
              {t.message}
            </div>
          ))}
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
