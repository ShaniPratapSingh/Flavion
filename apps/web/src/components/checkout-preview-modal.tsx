'use client';

import { AlertTriangle, CheckCircle2, Clock, MapPin, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { OrderPreviewDto } from '@twiggy/shared';
import { api, ApiClientError } from '@/lib/api';
import { formatDateTime, formatInr } from '@/lib/format';
import { PriceBreakdown } from './price-breakdown';
import { useApp } from './providers';
import { Button, ModalDialog, VegTypeBadge } from './ui';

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
      notify(`Order ${order.orderNumber} confirmed!`, 'success');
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
      title="Order preview"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-5">
        {/* Visibly distinct ORDER PREVIEW banner */}
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-[var(--warn-soft)] px-4 py-3 text-xs text-[var(--warn)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold tracking-wide uppercase">Order preview — not placed yet</p>
            <p className="mt-0.5 text-amber-900">
              Single-use confirmation expires at {formatDateTime(preview.expiresAt)}. Changing your
              cart automatically invalidates this preview.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-[var(--ink)]">{preview.restaurant.name}</p>
            <p className="text-xs text-[var(--ink-muted)]">
              {preview.restaurant.cuisine} · {preview.restaurant.city}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink)]">
            <Clock className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            {preview.eta.label}
          </span>
        </div>

        {/* Delivery address */}
        <div className="flex items-start gap-2.5 text-sm">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]" aria-hidden="true" />
          <div>
            <p className="font-semibold text-[var(--ink)]">{preview.deliveryAddress.label}</p>
            <p className="text-xs text-[var(--ink-muted)]">
              {preview.deliveryAddress.line1}
              {preview.deliveryAddress.line2 ? `, ${preview.deliveryAddress.line2}` : ''},{' '}
              {preview.deliveryAddress.city}
            </p>
          </div>
        </div>

        {/* Items */}
        <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
          {preview.items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[var(--ink)]">
                  {item.quantity} × {item.dishName}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <VegTypeBadge vegType={item.vegType} jainFriendly={item.jainFriendly} />
                  <span className="font-mono text-[11px] text-[var(--ink-subtle)]">
                    {item.dishId}
                  </span>
                </div>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums">
                {formatInr(item.lineTotal)}
              </span>
            </li>
          ))}
        </ul>

        {/* Transparent charges breakdown */}
        <div className="rounded-xl bg-[var(--surface)] px-4 py-3.5">
          <PriceBreakdown
            subtotal={preview.subtotal}
            deliveryFee={preview.deliveryFee}
            platformFee={preview.platformFee}
            tax={preview.tax}
            total={preview.total}
          />
        </div>

        <div className="flex items-center gap-2 text-xs font-medium text-[var(--safe)]">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Verified open kitchen, dietary rules, and allergen safety server-side.</span>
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
              <strong className="block font-semibold text-amber-950">
                High-value order approval required (above {formatInr(preview.highValueThresholdInr)})
              </strong>
              <span className="text-xs text-amber-900">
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

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <Button variant="outline" onClick={onClose}>
            Back to cart
          </Button>
          <Button disabled={!canPlace} onClick={() => void handlePlaceOrder()}>
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {placing ? 'Placing order…' : `Confirm & place · ${formatInr(preview.total)}`}
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
