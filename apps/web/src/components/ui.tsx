'use client';

import { Flame, Leaf, ShieldCheck, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { getCuisineMedia } from '@/lib/food-media';

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        width="34"
        height="34"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="10" fill="#F25C2A" />
        <path
          d="M11 21.5C11 17.3579 14.134 14 18 14C21.866 14 25 17.3579 25 21.5H11Z"
          fill="#FBF8F3"
        />
        <rect x="9.5" y="23" width="17" height="2.4" rx="1.2" fill="#FBF8F3" />
        <path d="M18 9.2L19.1 11.4L21.3 12.2L19.1 13L18 15.2L16.9 13L14.7 12.2L16.9 11.4L18 9.2Z" fill="#FFF0EA" />
      </svg>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[15px] font-bold tracking-tight text-[var(--ink)]">
            Twiggy <span className="text-[var(--brand)]">Genie</span>
          </span>
          <span className="text-[10px] font-medium tracking-wide text-[var(--ink-subtle)] uppercase">
            AI Food Commerce
          </span>
        </span>
      )}
    </span>
  );
}

export function VegTypeBadge({
  vegType,
  jainFriendly,
}: {
  vegType: 'veg' | 'egg' | 'nonveg';
  jainFriendly?: boolean;
}) {
  const styles =
    vegType === 'veg'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
      : vegType === 'egg'
        ? 'border-amber-300 bg-amber-50 text-amber-800'
        : 'border-red-300 bg-red-50 text-red-800';
  const label = vegType === 'veg' ? 'Veg' : vegType === 'egg' ? 'Egg' : 'Non-Veg';

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${styles}`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            vegType === 'veg'
              ? 'bg-emerald-600'
              : vegType === 'egg'
                ? 'bg-amber-600'
                : 'bg-red-600'
          }`}
          aria-hidden="true"
        />
        {label}
      </span>
      {jainFriendly && (
        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800">
          <Leaf className="h-3 w-3" aria-hidden="true" />
          Jain
        </span>
      )}
    </span>
  );
}

export function SpiceMeter({ level }: { level: number }) {
  const clamped = Math.max(0, Math.min(5, level));
  if (clamped === 0) {
    return <span className="text-[11px] font-medium text-[var(--ink-subtle)]">Mild / No spice</span>;
  }
  return (
    <span
      className="inline-flex items-center gap-0.5 text-[11px] text-[var(--brand)]"
      aria-label={`Spice level ${clamped} out of 5`}
      title={`Spice level ${clamped}/5`}
    >
      {Array.from({ length: clamped }).map((_, i) => (
        <Flame key={i} className="h-3 w-3 fill-current" aria-hidden="true" />
      ))}
      <span className="ml-1 font-medium text-[var(--ink-muted)]">{clamped}/5</span>
    </span>
  );
}

export function SafetyChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-[var(--safe-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--safe)]">
      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}

export function CuisineImage({
  cuisine,
  alt,
  className = '',
}: {
  cuisine: string;
  alt: string;
  className?: string;
}) {
  const media = getCuisineMedia(cuisine);
  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ backgroundColor: media.softBg }}
    >
      <img
        src={media.image}
        alt={alt}
        loading="lazy"
        className="h-full w-full object-cover"
        onError={(e) => {
          e.currentTarget.style.display = 'none';
        }}
      />
    </div>
  );
}

export function ModalDialog({
  open,
  onClose,
  title,
  children,
  maxWidthClass = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  maxWidthClass?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-heading"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        const dialog = ref.current;
        if (!dialog) return;
        const r = dialog.getBoundingClientRect();
        if (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        ) {
          onClose();
        }
      }}
      className={`m-auto w-[calc(100%-2rem)] ${maxWidthClass} rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-0 text-[var(--ink)] shadow-2xl`}
    >
      <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
        <h2 id="modal-heading" className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="focus-ring rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink)]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="max-h-[80vh] overflow-y-auto px-6 py-5">{children}</div>
    </dialog>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-[var(--surface-soft)] ${className}`}
      aria-hidden="true"
    />
  );
}
