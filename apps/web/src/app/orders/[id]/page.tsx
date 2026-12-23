'use client';

import { ORDER_PROGRESSION_SEQUENCE, type OrderDto } from '@twiggy/shared';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FastForward,
  MapPin,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useApp } from '@/components/providers';
import { Skeleton, VegTypeBadge } from '@/components/ui';
import { api, ApiClientError } from '@/lib/api';
import { formatDateTime, formatInr } from '@/lib/format';

export default function OrderTrackingPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;
  const { notify } = useApp();
  const [order, setOrder] = useState<OrderDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    try {
      const res = await api.getOrder(orderId);
      setOrder(res.order);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Order not found.');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void loadOrder();
    const timer = setInterval(() => void loadOrder(), 8000);
    return () => clearInterval(timer);
  }, [loadOrder]);

  async function handleCancel() {
    if (!order) return;
    setBusy(true);
    try {
      const res = await api.cancelOrder(order.id, 'Cancelled from order tracker');
      setOrder(res.order);
      notify('Order cancelled.', 'info');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Cannot cancel order.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdvance() {
    if (!order) return;
    setBusy(true);
    try {
      const res = await api.advanceOrder(order.id);
      setOrder(res.order);
      notify(`Status updated to ${res.order.status.replaceAll('_', ' ')}`, 'success');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Cannot advance status.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const currentStepIdx = order
    ? ORDER_PROGRESSION_SEQUENCE.indexOf(
        order.status as (typeof ORDER_PROGRESSION_SEQUENCE)[number],
      )
    : -1;
  const canCancel = order && (order.status === 'PLACED' || order.status === 'ACCEPTED');
  const canAdvance =
    order && order.status !== 'DELIVERED' && order.status !== 'CANCELLED';

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-4xl px-5 py-6 sm:px-7">
        <Link
          href="/orders"
          className="focus-ring inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--brand)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All orders
        </Link>

        {loading ? (
          <div className="mt-5 space-y-4">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        ) : errorMsg || !order ? (
          <div className="mt-5 rounded-2xl border border-red-200 bg-[var(--danger-soft)] p-6 text-sm text-[var(--danger)]">
            {errorMsg ?? 'Order not found.'}
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            {/* Header & Status Banner */}
            <section className="rounded-3xl border border-[var(--border)] bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-semibold text-[var(--ink-subtle)]">
                    {order.orderNumber}
                  </p>
                  <h1 className="mt-1 font-[var(--font-fraunces)] text-2xl font-semibold sm:text-3xl">
                    {order.status === 'CANCELLED'
                      ? 'Order Cancelled'
                      : order.status === 'DELIVERED'
                        ? 'Order Delivered'
                        : `Order ${order.status.replaceAll('_', ' ')}`}
                  </h1>
                  <p className="mt-1 text-sm text-[var(--ink-muted)]">
                    {order.restaurant.name} · {order.restaurant.city}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold">
                    <Clock className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                    {order.etaLabel}
                  </span>
                </div>
              </div>

              {/* 5-step Tracker */}
              {order.status === 'CANCELLED' ? (
                <div className="mt-5 flex items-center gap-2.5 rounded-2xl border border-red-200 bg-[var(--danger-soft)] px-4 py-3 text-sm font-medium text-[var(--danger)]">
                  <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>
                    Cancelled{order.cancelReason ? `: ${order.cancelReason}` : '.'}
                  </span>
                </div>
              ) : (
                <ol
                  aria-label="Order delivery progress"
                  className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5"
                >
                  {ORDER_PROGRESSION_SEQUENCE.map((step, idx) => {
                    const done = currentStepIdx >= idx;
                    const event = order.statusEvents.find((e) => e.status === step);
                    return (
                      <li
                        key={step}
                        className={`rounded-2xl border p-3 ${
                          done
                            ? 'border-emerald-200 bg-[var(--safe-soft)] text-[var(--safe)]'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-subtle)]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-bold">
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${done ? 'opacity-100' : 'opacity-30'}`}
                            aria-hidden="true"
                          />
                          <span>{step.replaceAll('_', ' ')}</span>
                        </div>
                        <p className="mt-1 text-[10px] opacity-80">
                          {event ? formatDateTime(event.createdAt) : 'Pending'}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              )}

              {/* Actions */}
              <div className="mt-5 flex flex-wrap gap-2.5">
                {canAdvance && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAdvance()}
                    className="focus-ring inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold hover:border-[var(--brand)] hover:text-[var(--brand)] disabled:opacity-50"
                  >
                    <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                    Simulate next status
                  </button>
                )}
                {canCancel && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCancel()}
                    className="focus-ring inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-[var(--danger-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--danger)] hover:bg-red-100 disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Cancel order
                  </button>
                )}
              </div>
            </section>

            {/* Details Grid */}
            <div className="grid gap-5 md:grid-cols-2">
              <section className="rounded-2xl border border-[var(--border)] bg-white p-5">
                <h2 className="text-sm font-bold">Order receipt</h2>
                <ul className="mt-3 divide-y divide-[var(--border)]">
                  {order.items.map((item) => (
                    <li key={item.id} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <p className="font-medium">
                          {item.quantity} × {item.dishName}
                        </p>
                        <div className="mt-1 flex items-center gap-2">
                          <VegTypeBadge vegType={item.vegType} />
                          <span className="font-mono text-[10px] text-[var(--ink-subtle)]">
                            {item.dishId}
                          </span>
                        </div>
                      </div>
                      <span className="font-semibold tabular-nums">
                        {formatInr(item.lineTotal)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 space-y-1 border-t border-[var(--border)] pt-3 text-xs">
                  <div className="flex justify-between text-[var(--ink-muted)]">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatInr(order.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[var(--ink-muted)]">
                    <span>Delivery fee</span>
                    <span className="tabular-nums">
                      {order.deliveryFee === 0 ? 'Free' : formatInr(order.deliveryFee)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[var(--ink-muted)]">
                    <span>Platform fee</span>
                    <span className="tabular-nums">{formatInr(order.platformFee)}</span>
                  </div>
                  <div className="flex justify-between text-[var(--ink-muted)]">
                    <span>Taxes</span>
                    <span className="tabular-nums">{formatInr(order.tax)}</span>
                  </div>
                  <div className="flex justify-between border-t border-[var(--border)] pt-2 text-sm font-bold">
                    <span>Total paid</span>
                    <span className="tabular-nums">{formatInr(order.total)}</span>
                  </div>
                </div>
              </section>

              <div className="space-y-5">
                <section className="rounded-2xl border border-[var(--border)] bg-white p-5">
                  <h2 className="text-sm font-bold">Delivery address</h2>
                  <div className="mt-3 flex items-start gap-2.5 text-sm">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]" />
                    <div>
                      <p className="font-semibold">{order.deliveryAddress.label}</p>
                      <p className="text-xs text-[var(--ink-muted)]">
                        {order.deliveryAddress.line1}
                        {order.deliveryAddress.line2 ? `, ${order.deliveryAddress.line2}` : ''},{' '}
                        {order.deliveryAddress.city}
                      </p>
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-[var(--border)] bg-white p-5">
                  <h2 className="text-sm font-bold">Timeline</h2>
                  <ol className="mt-3 space-y-3">
                    {order.statusEvents.map((ev) => (
                      <li key={ev.id} className="flex items-start justify-between gap-2 text-xs">
                        <div>
                          <p className="font-semibold text-[var(--ink)]">
                            {ev.status.replaceAll('_', ' ')}
                          </p>
                          <p className="text-[var(--ink-muted)]">{ev.message}</p>
                        </div>
                        <span className="shrink-0 text-[10px] text-[var(--ink-subtle)]">
                          {formatDateTime(ev.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
