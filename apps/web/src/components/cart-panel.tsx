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
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useState } from 'react';
import type { OrderPreviewDto } from '@twiggy/shared';
import { api, ApiClientError } from '@/lib/api';
import { formatAllergenLabel, formatDietLabel, formatInr } from '@/lib/format';
import { PriceBreakdown } from './price-breakdown';
import { useApp } from './providers';
import { Button, VegTypeBadge } from './ui';

// Code-split CheckoutPreviewModal so it only downloads when preview is opened
const CheckoutPreviewModal = dynamic(
  () => import('./checkout-preview-modal').then((m) => m.CheckoutPreviewModal),
  { ssr: false },
);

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
            className="focus-ring rounded-md px-1.5 py-1 text-xs font-medium text-[var(--ink-subtle)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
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
            <p className="mt-0.5 text-[11px] text-emerald-900">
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
            <p className="mt-1 max-w-[210px] text-xs text-[var(--ink-muted)]">
              Carts are private and guarded by your recorded diet and allergies.
            </p>
            <Link
              href="/login"
              className="focus-ring mt-4 inline-flex min-h-[38px] items-center rounded-xl bg-[var(--brand)] px-4 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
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
            <p className="mt-1 max-w-[210px] text-xs text-[var(--ink-muted)]">
              Ask Flavion Genie for recommendations or browse kitchens to add dishes.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {cart.restaurant && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
                <Link
                  href={`/restaurants/${cart.restaurant.id}`}
                  className="focus-ring rounded text-sm font-semibold hover:text-[var(--brand)]"
                >
                  {cart.restaurant.name}
                </Link>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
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
                      className="focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--ink-subtle)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-lg border border-[var(--border-control)] bg-[var(--surface)]">
                      <button
                        type="button"
                        onClick={() => void updateCartItem(item.dishId, item.quantity - 1)}
                        aria-label={`Decrease quantity of ${item.dishName}`}
                        className="focus-ring flex h-8 w-8 items-center justify-center rounded-l-lg text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]"
                      >
                        <Minus className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <span className="min-w-[1.75rem] text-center text-xs font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => void updateCartItem(item.dishId, item.quantity + 1)}
                        aria-label={`Increase quantity of ${item.dishName}`}
                        className="focus-ring flex h-8 w-8 items-center justify-center rounded-r-lg text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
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
            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-[var(--warn-soft)] px-2.5 py-2 text-[11px] font-medium text-[var(--warn)]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Above {formatInr(cart.highValueThresholdInr)} — extra approval required at preview.
              </span>
            </div>
          )}

          {cart.budgetStatus.exceedsBudget && cart.budgetStatus.userBudget !== null && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-[var(--warn-soft)] px-2.5 py-2 text-[11px] text-[var(--warn)]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Exceeds your default budget of {formatInr(cart.budgetStatus.userBudget)}.
              </span>
            </div>
          )}

          <PriceBreakdown
            compact
            subtotal={cart.subtotal}
            deliveryFee={cart.deliveryFee}
            platformFee={cart.platformFee}
            tax={cart.tax}
            total={cart.total}
          />

          <Button
            disabled={previewing}
            onClick={() => void handlePreviewOrder()}
            className="w-full"
          >
            {previewing ? 'Preparing preview…' : `Preview order · ${formatInr(cart.total)}`}
          </Button>
          <p className="text-center text-[11px] text-[var(--ink-subtle)]">
            Orders are never placed until you explicitly confirm.
          </p>
        </div>
      )}

      {previewData && (
        <CheckoutPreviewModal
          open={previewData !== null}
          preview={previewData}
          onClose={() => setPreviewData(null)}
        />
      )}
    </div>
  );
}
