'use client';

import {
  AlertTriangle,
  Clock,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { OrderPreviewDto } from '@twiggy/shared';
import { api, ApiClientError } from '@/lib/api';
import { formatAllergenLabel, formatDietLabel, formatInr } from '@/lib/format';
import { CheckoutPreviewModal } from './checkout-preview-modal';
import { useApp } from './providers';
import { VegTypeBadge } from './ui';

export function CartPanel({ onCloseDrawer }: { onCloseDrawer?: () => void }) {
  const { user, cart, updateCartItem, removeCartItem, clearCart, notify } = useApp();
  const [previewing, setPreviewing] = useState(false);
  const [previewData, setPreviewData] = useState<OrderPreviewDto | null>(null);

  async function handlePreviewOrder() {
    setPreviewing(true);
    try {
      const { preview } = await api.previewOrder();
      setPreviewData(preview);
      onCloseDrawer?.();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : 'Unable to generate order preview.';
      notify(msg, 'error');
    } finally {
      setPreviewing(false);
    }
  }

  return (
    <div className="flex h-full flex-col bg-[var(--surface-elevated)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4.5 w-4.5 text-[var(--brand)]" aria-hidden="true" />
          <h2 className="text-sm font-bold tracking-tight">Live Cart</h2>
          {cart && cart.itemCount > 0 && (
            <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--brand)] tabular-nums">
              {cart.itemCount}
            </span>
          )}
        </div>
        {cart && cart.itemCount > 0 && (
          <button
            type="button"
            onClick={() => void clearCart()}
            className="focus-ring text-xs font-medium text-[var(--ink-subtle)] hover:text-[var(--danger)]"
          >
            Clear
          </button>
        )}
      </div>

      {/* Active dietary safety bar */}
      {user && (
        <div className="border-b border-[var(--border)] bg-[var(--safe-soft)] px-5 py-2.5 text-xs text-[var(--safe)]">
          <div className="flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{formatDietLabel(user.diet)} safety active</span>
          </div>
          {user.allergens.length > 0 && (
            <p className="mt-0.5 text-[11px] opacity-90">
              Blocking: {user.allergens.map(formatAllergenLabel).join(', ')}
            </p>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {!user ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="mb-3 rounded-2xl bg-[var(--surface-soft)] p-3.5 text-[var(--ink-subtle)]">
              <ShoppingBag className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold">Sign in to build your cart</p>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              Carts are private and protected by your dietary profile.
            </p>
            <Link
              href="/login"
              className="focus-ring mt-4 rounded-xl bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
            >
              Sign in
            </Link>
          </div>
        ) : !cart || cart.items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="mb-3 rounded-2xl bg-[var(--surface-soft)] p-3.5 text-[var(--ink-subtle)]">
              <ShoppingBag className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold">Your cart is empty</p>
            <p className="mt-1 max-w-[200px] text-xs text-[var(--ink-muted)]">
              Ask Genie for recommendations or browse restaurants to add dishes.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {cart.restaurant && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
                <Link
                  href={`/restaurants/${cart.restaurant.id}`}
                  className="text-sm font-semibold hover:text-[var(--brand)]"
                >
                  {cart.restaurant.name}
                </Link>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--ink-muted)]">
                  <span>{cart.restaurant.city}</span>
                  {cart.eta && (
                    <span className="inline-flex items-center gap-1 font-medium text-[var(--ink)]">
                      <Clock className="h-3 w-3 text-[var(--brand)]" aria-hidden="true" />
                      {cart.eta.label}
                    </span>
                  )}
                </div>
              </div>
            )}

            <ul className="divide-y divide-[var(--border)]">
              {cart.items.map((item) => (
                <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium leading-snug">{item.dishName}</p>
                      <div className="mt-1 flex items-center gap-2">
                        <VegTypeBadge vegType={item.vegType} jainFriendly={item.jainFriendly} />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void removeCartItem(item.dishId)}
                      aria-label={`Remove ${item.dishName}`}
                      className="focus-ring rounded-md p-1 text-[var(--ink-subtle)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                      <button
                        type="button"
                        onClick={() => void updateCartItem(item.dishId, item.quantity - 1)}
                        aria-label={`Decrease quantity of ${item.dishName}`}
                        className="focus-ring rounded-l-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="min-w-[1.75rem] text-center text-xs font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => void updateCartItem(item.dishId, item.quantity + 1)}
                        aria-label={`Increase quantity of ${item.dishName}`}
                        className="focus-ring rounded-r-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="text-sm font-semibold tabular-nums">
                      {formatInr(item.lineTotal)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Footer summary & Preview Order CTA */}
      {user && cart && cart.items.length > 0 && (
        <div className="space-y-3 border-t border-[var(--border)] bg-[var(--surface)] px-5 py-4">
          {cart.requiresHighValueApproval && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-[var(--warn-soft)] px-2.5 py-2 text-[11px] font-medium text-[var(--warn)]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Above {formatInr(cart.highValueThresholdInr)} — extra approval required at preview.
              </span>
            </div>
          )}

          {cart.budgetStatus.exceedsBudget && cart.budgetStatus.userBudget !== null && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-[var(--warn-soft)] px-2.5 py-2 text-[11px] text-[var(--warn)]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Exceeds your default budget of {formatInr(cart.budgetStatus.userBudget)}.
              </span>
            </div>
          )}

          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-[var(--ink-muted)]">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatInr(cart.subtotal)}</span>
            </div>
            <div className="flex justify-between text-[var(--ink-muted)]">
              <span>Delivery fee</span>
              <span className="tabular-nums">
                {cart.deliveryFee === 0 ? 'Free' : formatInr(cart.deliveryFee)}
              </span>
            </div>
            <div className="flex justify-between text-[var(--ink-muted)]">
              <span>Platform fee</span>
              <span className="tabular-nums">{formatInr(cart.platformFee)}</span>
            </div>
            <div className="flex justify-between text-[var(--ink-muted)]">
              <span>Taxes (5%)</span>
              <span className="tabular-nums">{formatInr(cart.tax)}</span>
            </div>
            <div className="flex justify-between border-t border-[var(--border)] pt-2 text-sm font-bold">
              <span>Total payable</span>
              <span className="tabular-nums">{formatInr(cart.total)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={previewing}
            onClick={() => void handlePreviewOrder()}
            className="focus-ring w-full rounded-xl bg-[var(--brand)] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--brand-hover)] disabled:opacity-60"
          >
            {previewing ? 'Preparing preview…' : `Preview order · ${formatInr(cart.total)}`}
          </button>
          <p className="text-center text-[10px] text-[var(--ink-subtle)]">
            Orders are never placed until you explicitly confirm.
          </p>
        </div>
      )}

      <CheckoutPreviewModal
        open={previewData !== null}
        preview={previewData}
        onClose={() => setPreviewData(null)}
      />
    </div>
  );
}
