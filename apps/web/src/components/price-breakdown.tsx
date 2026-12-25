import { formatInr } from '@/lib/format';

export function PriceBreakdown({
  subtotal,
  deliveryFee,
  platformFee,
  tax,
  total,
  totalLabel = 'Total payable',
  compact = false,
}: {
  subtotal: number;
  deliveryFee: number;
  platformFee: number;
  tax: number;
  total: number;
  totalLabel?: string;
  compact?: boolean;
}) {
  const rowClass = compact ? 'text-xs' : 'text-sm';
  const totalClass = compact ? 'text-sm' : 'text-base';

  return (
    <div className={`space-y-1.5 ${rowClass}`}>
      <div className="flex justify-between text-[var(--ink-muted)]">
        <span>Food subtotal</span>
        <span className="tabular-nums">{formatInr(subtotal)}</span>
      </div>
      <div className="flex justify-between text-[var(--ink-muted)]">
        <span>Delivery fee</span>
        <span className="tabular-nums">
          {deliveryFee === 0 ? (
            <span className="font-semibold text-[var(--safe)]">Free</span>
          ) : (
            formatInr(deliveryFee)
          )}
        </span>
      </div>
      <div className="flex justify-between text-[var(--ink-muted)]">
        <span>Platform fee</span>
        <span className="tabular-nums">{formatInr(platformFee)}</span>
      </div>
      <div className="flex justify-between text-[var(--ink-muted)]">
        <span>Taxes (GST 5%)</span>
        <span className="tabular-nums">{formatInr(tax)}</span>
      </div>
      <div
        className={`flex justify-between border-t border-[var(--border)] pt-2 font-bold text-[var(--ink)] ${totalClass}`}
      >
        <span>{totalLabel}</span>
        <span className="tabular-nums">{formatInr(total)}</span>
      </div>
    </div>
  );
}
