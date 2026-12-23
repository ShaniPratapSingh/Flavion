'use client';

import { AlertTriangle, CheckCircle2, Clock, MapPin, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { OrderPreviewDto } from '@twiggy/shared';
import { api, ApiClientError } from '@/lib/api';
import { formatDateTime, formatInr } from '@/lib/format';
import { useApp } from './providers';
import { ModalDialog, VegTypeBadge } from './ui';

export function CheckoutPreviewModal({
  open,
  preview,
  onClose,
}: {
  open: boolean;
  preview: OrderPreviewDto | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const { refreshCart, notify } = useApp();
  const [highValueChecked, setHighValueChecked] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!preview) return null;

  const needsHv = preview.requiresHighValueApproval && !preview.highValueApproved;
  const canPlace = !placing && (!needsHv || highValueChecked);

  async function handlePlaceOrder() {
    if (!preview) return;
    setErrorMsg(null);
    setPlacing(true);
    try {
      if (needsHv) {
        await api.acknowledgeHighValue(preview.confirmationId);
      }
      const { order } = await api.placeOrder({
        confirmationId: preview.confirmationId,
        highValueApproved: needsHv ? true : undefined,
      });
      await refreshCart();
      setHighValueChecked(false);
      onClose();
      notify(`Order ${order.orderNumber} placed!`, 'success');
      router.push(`/orders/${order.id}`);
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : 'Could not place order. Please try again.';
      setErrorMsg(msg);
    } finally {
      setPlacing(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        setHighValueChecked(false);
        setErrorMsg(null);
        onClose();
      }}
      title="Confirm your order preview"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-5">
        {/* Visibly distinct PREVIEW state banner */}
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-[var(--warn-soft)] px-3.5 py-2.5 text-xs text-[var(--warn)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Order preview — not placed yet</p>
            <p className="mt-0.5 opacity-90">
              Single-use confirmation expires at {formatDateTime(preview.expiresAt)}. Review your
              items, safety status, and charges before placing the order.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <div>
            <p className="text-sm font-semibold">{preview.restaurant.name}</p>
            <p className="text-xs text-[var(--ink-muted)]">
              {preview.restaurant.cuisine} · {preview.restaurant.city}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink-muted)]">
            <Clock className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            {preview.eta.label}
          </span>
        </div>

        {/* Delivery address */}
        <div className="flex items-start gap-2.5 text-sm">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]" aria-hidden="true" />
          <div>
            <p className="font-medium text-[var(--ink)]">{preview.deliveryAddress.label}</p>
            <p className="text-xs text-[var(--ink-muted)]">
              {preview.deliveryAddress.line1}
              {preview.deliveryAddress.line2 ? `, ${preview.deliveryAddress.line2}` : ''},{' '}
              {preview.deliveryAddress.city}
            </p>
          </div>
        </div>

        {/* Items */}
        <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
          {preview.items.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {item.quantity} × {item.dishName}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <VegTypeBadge vegType={item.vegType} jainFriendly={item.jainFriendly} />
                  <span className="font-mono text-[10px] text-[var(--ink-subtle)]">
                    {item.dishId}
                  </span>
                </div>
              </div>
              <span className="text-sm font-semibold tabular-nums">
                {formatInr(item.lineTotal)}
              </span>
            </div>
          ))}
        </div>

        {/* Transparent charges breakdown */}
        <div className="space-y-1.5 rounded-xl bg-[var(--surface)] px-4 py-3 text-sm">
          <div className="flex justify-between text-[var(--ink-muted)]">
            <span>Food subtotal</span>
            <span className="tabular-nums">{formatInr(preview.subtotal)}</span>
          </div>
          <div className="flex justify-between text-[var(--ink-muted)]">
            <span>Delivery fee</span>
            <span className="tabular-nums">
              {preview.deliveryFee === 0 ? 'Free' : formatInr(preview.deliveryFee)}
            </span>
          </div>
          <div className="flex justify-between text-[var(--ink-muted)]">
            <span>Platform fee</span>
            <span className="tabular-nums">{formatInr(preview.platformFee)}</span>
          </div>
          <div className="flex justify-between text-[var(--ink-muted)]">
            <span>Taxes (GST 5%)</span>
            <span className="tabular-nums">{formatInr(preview.tax)}</span>
          </div>
          <div className="flex justify-between border-t border-[var(--border)] pt-2 text-base font-bold">
            <span>Total payable</span>
            <span className="tabular-nums">{formatInr(preview.total)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium text-[var(--safe)]">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Verified open restaurant, dietary compatibility, and allergen safety server-side.</span>
        </div>

        {/* Extra explicit acknowledgement for > ₹2,000 orders */}
        {needsHv && (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm">
            <input
              type="checkbox"
              checked={highValueChecked}
              onChange={(e) => setHighValueChecked(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--brand)]"
            />
            <span>
              <strong className="block font-semibold text-amber-900">
                High-value order approval required (above {formatInr(preview.highValueThresholdInr)})
              </strong>
              <span className="text-xs text-amber-800">
                I explicitly approve placing this order totaling {formatInr(preview.total)}.
              </span>
            </span>
          </label>
        )}

        {errorMsg && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]"
          >
            {errorMsg}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="focus-ring rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]"
          >
            Back to cart
          </button>
          <button
            type="button"
            disabled={!canPlace}
            onClick={() => void handlePlaceOrder()}
            className="focus-ring inline-flex items-center gap-2 rounded-xl bg-[var(--brand)] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--brand-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {placing ? 'Placing order…' : `Confirm & place · ${formatInr(preview.total)}`}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
