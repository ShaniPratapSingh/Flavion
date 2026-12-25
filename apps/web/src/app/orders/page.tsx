'use client';

import type { OrderDto } from '@twiggy/shared';
import { ArrowRight, Clock, Package } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useApp } from '@/components/providers';
import { EmptyState, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDateTime, formatInr } from '@/lib/format';

function statusStyle(status: string) {
  if (status === 'DELIVERED') return 'border-emerald-300 bg-[var(--safe-soft)] text-[var(--safe)]';
  if (status === 'CANCELLED') return 'border-red-300 bg-[var(--danger-soft)] text-[var(--danger)]';
  return 'border-amber-300 bg-[var(--warn-soft)] text-[var(--warn)]';
}

export default function OrdersPage() {
  const { user, authLoading } = useApp();
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    api
      .listOrders()
      .then((res) => setOrders(res.orders))
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-7">
        <h1 className="font-[var(--font-fraunces)] text-2xl font-semibold tracking-tight sm:text-3xl">
          My Orders
        </h1>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          Track live order statuses, timestamps, and itemized receipts.
        </p>

        {authLoading || loading ? (
          <div className="mt-6 space-y-3">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : !user ? (
          <div className="mt-6">
            <EmptyState
              icon={<Package className="h-6 w-6" aria-hidden="true" />}
              title="Sign in to view your orders"
              description="Your order history and live tracking timeline are private to your account."
              action={
                <Link
                  href="/login"
                  className="focus-ring inline-flex min-h-[40px] items-center rounded-xl bg-[var(--brand)] px-5 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
                >
                  Sign in
                </Link>
              }
            />
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              icon={<Package className="h-6 w-6" aria-hidden="true" />}
              title="No orders yet"
              description="Explore restaurants or ask Flavion Genie to prepare your first meal."
              action={
                <Link
                  href="/explore"
                  className="focus-ring inline-flex min-h-[40px] items-center rounded-xl bg-[var(--brand)] px-5 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
                >
                  Explore restaurants
                </Link>
              }
            />
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {orders.map((order) => (
              <Link
                key={order.id}
                href={`/orders/${order.id}`}
                className="focus-ring flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border)] bg-white p-5 transition hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-soft)] sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--ink-subtle)]">
                      {order.orderNumber}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusStyle(order.status)}`}
                    >
                      {order.status.replaceAll('_', ' ')}
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-base font-semibold text-[var(--ink)]">
                    {order.restaurant.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                    {order.items.map((i) => `${i.quantity}× ${i.dishName}`).join(', ')}
                  </p>
                  <p className="mt-2 inline-flex flex-wrap items-center gap-3 text-[11px] text-[var(--ink-subtle)]">
                    <span>{formatDateTime(order.placedAt)}</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {order.etaLabel}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-base font-bold tabular-nums">{formatInr(order.total)}</span>
                  <ArrowRight className="h-4 w-4 text-[var(--ink-subtle)]" aria-hidden="true" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
