'use client';

import { Flame, Leaf, ShieldCheck, X } from 'lucide-react';
import Image from 'next/image';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { getCuisineMedia } from '@/lib/food-media';

export function BrandLogo({
  compact = false,
  tone = 'light',
}: {
  compact?: boolean;
  tone?: 'light' | 'dark';
}) {
  const titleColor = tone === 'dark' ? 'text-[#faf7f2]' : 'text-[var(--ink)]';
  const subColor = tone === 'dark' ? 'text-[#cfc5b6]' : 'text-[var(--ink-subtle)]';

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
        <rect width="36" height="36" rx="10" fill="#C2411C" />
        <path
          d="M10.5 22C10.5 17.5817 13.8579 14 18 14C22.1421 14 25.5 17.5817 25.5 22H10.5Z"
          fill="#FAF7F2"
        />
        <rect x="8.5" y="23.5" width="19" height="2.6" rx="1.3" fill="#FAF7F2" />
        <path
          d="M18 7.6L19.2 10.3L21.9 11.4L19.2 12.5L18 15.2L16.8 12.5L14.1 11.4L16.8 10.3L18 7.6Z"
          fill="#FFE6DA"
        />
      </svg>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className={`text-[16px] font-bold tracking-[0.06em] uppercase ${titleColor}`}
          >
            Flavion
          </span>
          <span className={`mt-0.5 text-[10px] font-medium tracking-wide ${subColor}`}>
            Taste meets intelligence
          </span>
        </span>
      )}
    </span>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--brand)] text-white shadow-xs hover:bg-[var(--brand-hover)] disabled:opacity-55',
  secondary:
    'bg-[var(--ink)] text-[#faf7f2] hover:bg-[var(--brand)] disabled:opacity-55',
  outline:
    'border border-[var(--border-control)] bg-white text-[var(--ink)] hover:border-[var(--brand)] hover:text-[var(--brand)] disabled:opacity-50',
  ghost:
    'text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink)] disabled:opacity-50',
  danger:
    'border border-red-300 bg-[var(--danger-soft)] text-[var(--danger)] hover:bg-red-100 disabled:opacity-50',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] px-3 py-1.5 text-xs rounded-xl',
  md: 'min-h-[42px] px-4 py-2 text-sm rounded-xl',
  lg: 'min-h-[48px] px-6 py-3 text-sm rounded-xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button
      type={type}
      className={`focus-ring inline-flex cursor-pointer items-center justify-center gap-2 font-semibold transition disabled:cursor-not-allowed ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
      {...props}
    />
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
      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
      : vegType === 'egg'
        ? 'border-amber-300 bg-amber-50 text-amber-900'
        : 'border-red-300 bg-red-50 text-red-900';
  const dot =
    vegType === 'veg'
      ? 'bg-emerald-700'
      : vegType === 'egg'
        ? 'bg-amber-700'
        : 'bg-red-700';
  const label = vegType === 'veg' ? 'Veg' : vegType === 'egg' ? 'Egg' : 'Non-Veg';

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${styles}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" />
        {label}
      </span>
      {jainFriendly && (
        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-[var(--safe-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--safe)]">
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
    return (
      <span className="text-[11px] font-medium text-[var(--ink-subtle)]">Mild / No spice</span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-0.5 text-[11px] text-[var(--brand-accent)]"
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
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-[var(--safe-soft)] px-3 py-1 text-xs font-semibold text-[var(--safe)]">
      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}

/**
 * Next.js-optimized cuisine photo with AVIF/WebP negotiation, responsive sizes,
 * explicit container aspect ratio (zero CLS), LCP priority support, and graceful fallback.
 */
export function CuisineImage({
  cuisine,
  alt,
  className = '',
  sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw',
  priority = false,
  fetchPriority,
}: {
  cuisine: string;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
  fetchPriority?: 'high' | 'low' | 'auto';
}) {
  const media = getCuisineMedia(cuisine);
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ backgroundColor: media.softBg }}
    >
      {!failed ? (
        <Image
          src={media.image}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          fetchPriority={fetchPriority}
          loading={priority ? undefined : 'lazy'}
          className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center text-3xl"
          aria-hidden="true"
        >
          {media.emoji}
        </div>
      )}
    </div>
  );
}

/**
 * Native <dialog> modal following modern-web-guidance:
 * - Unique heading ID via useId() (zero duplicate ID collisions)
 * - No redundant role="dialog" / aria-modal (native showModal() provides them)
 * - Safe pointerdown + pointerup outside light-dismiss (prevents drag-select dismissal)
 */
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
  const headingId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function isOutside(e: React.PointerEvent<HTMLDialogElement>, dialog: HTMLDialogElement) {
    const r = dialog.getBoundingClientRect();
    return (
      e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
    );
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={headingId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        const dialog = ref.current;
        pressedOutsideRef.current = dialog ? isOutside(e, dialog) : false;
      }}
      onPointerUp={(e) => {
        const dialog = ref.current;
        if (pressedOutsideRef.current && dialog && isOutside(e, dialog)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
      className={`m-auto w-[calc(100%-2rem)] ${maxWidthClass} rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-0 text-[var(--ink)] shadow-[var(--shadow-elevated)]`}
    >
      <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="focus-ring flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink)]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[80vh] overflow-y-auto px-6 py-5">{children}</div>
    </dialog>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-white px-6 py-12 text-center shadow-[var(--shadow-soft)]">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-soft)] text-[var(--ink-subtle)]">
        {icon}
      </div>
      <h2 className="text-base font-semibold text-[var(--ink)]">{title}</h2>
      <p className="mt-1 max-w-sm text-sm text-[var(--ink-muted)]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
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
