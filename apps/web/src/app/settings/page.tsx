'use client';

import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AppShell } from '@/components/app-shell';
import { useApp } from '@/components/providers';
import { Button, EmptyState, ModalDialog, Skeleton } from '@/components/ui';
import { api, ApiClientError } from '@/lib/api';
import { formatDateTime } from '@/lib/format';

interface TokenRow {
  id: string;
  label: string;
  tokenPrefix: string;
  source: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

interface AuditLogRow {
  id: string;
  channel: string;
  toolName: string;
  status: string;
  errorCode: string | null;
  durationMs: number;
  createdAt: string;
}

type EnvTab = 'local' | 'production';
type ClientTab = 'claude' | 'cursor' | 'inspector' | 'curl';

const EXPIRY_OPTIONS = [
  { label: '7 days', hours: 24 * 7 },
  { label: '30 days (default)', hours: 24 * 30 },
  { label: '90 days', hours: 24 * 90 },
  { label: '1 year', hours: 24 * 365 },
] as const;

const MCP_TOOLS: ReadonlyArray<{
  name: string;
  access: 'Read-only' | 'Mutating';
  summary: string;
  note: string;
}> = [
  {
    name: 'search_restaurants',
    access: 'Read-only',
    summary: 'Search live kitchens by query, city, cuisine, diet, price, rating, spice, or ETA.',
    note: 'Tags descriptions as UNTRUSTED_VENDOR_DATA.',
  },
  {
    name: 'get_menu',
    access: 'Read-only',
    summary: 'Return exact menu dishes (D0001–D3000) with diet and allergen compatibility.',
    note: 'Requires restaurant_id (e.g. R001).',
  },
  {
    name: 'add_to_cart',
    access: 'Mutating',
    summary: 'Add a dish to your private cart with strict server-side safety checks.',
    note: 'Blocks diet, allergen, closed-store & mixed-kitchen.',
  },
  {
    name: 'view_cart',
    access: 'Read-only',
    summary: 'Inspect your current items, fees, taxes, total payable, ETA, and budget status.',
    note: 'Strictly scoped to the authenticated token owner.',
  },
  {
    name: 'preview_order',
    access: 'Mutating',
    summary: 'Re-validate cart and issue a single-use, 5-minute confirmation_id.',
    note: 'Withholds confirmation_id above ₹2,000 until approved.',
  },
  {
    name: 'place_order',
    access: 'Mutating',
    summary: 'Atomically place an order using an unused, unexpired confirmation_id.',
    note: 'Rejects missing, replayed, foreign, or stale tokens.',
  },
  {
    name: 'track_order',
    access: 'Read-only',
    summary: 'Fetch current order status and timestamped status_events history.',
    note: 'Owner-scoped; foreign order IDs return not found.',
  },
  {
    name: 'cancel_order',
    access: 'Mutating',
    summary: 'Cancel your order while still in PLACED or ACCEPTED status.',
    note: 'Blocked once PREPARING, OUT_FOR_DELIVERY, or DELIVERED.',
  },
];

const SAFE_ERROR_HINTS: Record<string, string> = {
  ALLERGEN_VIOLATION: 'Blocked by recorded allergen protection policy.',
  DIET_VIOLATION: 'Blocked because dish conflicts with your dietary setting.',
  RESTAURANT_CLOSED: 'Blocked because the kitchen is currently closed.',
  HIGH_VALUE_APPROVAL_REQUIRED: 'Extra explicit approval required for orders above ₹2,000.',
  CONFIRMATION_REQUIRED: 'Missing valid order preview confirmation ID.',
  CONFIRMATION_INVALID: 'Confirmation ID was invalid or not owned by your account.',
  CONFIRMATION_EXPIRED: 'Confirmation ID expired (5-minute limit).',
  CONFIRMATION_ALREADY_USED: 'Confirmation ID was already consumed (replay blocked).',
  CART_CHANGED_SINCE_PREVIEW: 'Cart changed after preview; a fresh preview is required.',
  CART_RESTAURANT_MISMATCH: 'Clear your cart before adding items from a different kitchen.',
  CART_EMPTY: 'No items in cart to preview.',
  ORDER_NOT_CANCELLABLE: 'Order has progressed past the cancellable window.',
  NOT_FOUND: 'Requested resource was not found for your account.',
  FORBIDDEN: 'Action not permitted for this account.',
  VALIDATION_ERROR: 'Request parameters failed schema validation.',
  INTERNAL_ERROR: 'Server error while executing tool.',
};

function isLocalHostname(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.startsWith('192.168.') ||
    hostname.startsWith('10.') ||
    hostname.endsWith('.local')
  );
}

function getTokenStatus(row: TokenRow): 'active' | 'revoked' | 'expired' {
  if (row.revokedAt) return 'revoked';
  if (row.expiresAt && new Date(row.expiresAt).getTime() <= Date.now()) return 'expired';
  return 'active';
}

function CopyButton({
  value,
  label = 'Copy',
  onCopied,
}: {
  value: string;
  label?: string;
  onCopied: (msg: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied(`${label} copied to clipboard`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onCopied('Clipboard unavailable — please select and copy manually.');
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className="focus-ring inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--ink)] transition hover:border-[var(--brand)] hover:text-[var(--brand)]"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-[var(--safe)]" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

export default function SettingsPage() {
  const { user, authLoading, notify } = useApp();

  // Dynamic active environment detection (zero hardcoded fake production domains)
  const [runtimeHost, setRuntimeHost] = useState<{
    protocol: string;
    hostname: string;
    origin: string;
  } | null>(null);

  useEffect(() => {
    setRuntimeHost({
      protocol: window.location.protocol,
      hostname: window.location.hostname,
      origin: window.location.origin,
    });
  }, []);

  const configuredApiBase = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? '';
  const isLocalActive = useMemo(() => {
    if (configuredApiBase) {
      try {
        return isLocalHostname(new URL(configuredApiBase).hostname);
      } catch {
        return false;
      }
    }
    return runtimeHost ? isLocalHostname(runtimeHost.hostname) : true;
  }, [configuredApiBase, runtimeHost]);

  const localEndpoint = 'http://localhost:4000/mcp';
  const hasExplicitProductionUrl = Boolean(
    (configuredApiBase && !isLocalActive) ||
      (runtimeHost && !isLocalHostname(runtimeHost.hostname)),
  );
  const productionEndpoint = useMemo(() => {
    if (configuredApiBase && !isLocalActive) {
      return `${configuredApiBase}/mcp`;
    }
    if (runtimeHost && !isLocalHostname(runtimeHost.hostname)) {
      return `${runtimeHost.origin}/mcp`;
    }
    return 'https://<YOUR_BACKEND_DOMAIN>/mcp';
  }, [configuredApiBase, isLocalActive, runtimeHost]);

  const activeEndpoint = useMemo(() => {
    if (configuredApiBase) return `${configuredApiBase}/mcp`;
    if (runtimeHost && isLocalHostname(runtimeHost.hostname)) {
      return `${runtimeHost.protocol}//${runtimeHost.hostname}:4000/mcp`;
    }
    return productionEndpoint;
  }, [configuredApiBase, runtimeHost, productionEndpoint]);

  const [envTab, setEnvTab] = useState<EnvTab>('local');
  const [clientTab, setClientTab] = useState<ClientTab>('claude');

  useEffect(() => {
    setEnvTab(isLocalActive ? 'local' : 'production');
  }, [isLocalActive]);

  const snippetEndpoint = envTab === 'local' ? localEndpoint : productionEndpoint;

  // Data state
  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshingLogs, setRefreshingLogs] = useState(false);

  // Create token form state
  const [label, setLabel] = useState('');
  const [expiresInHours, setExpiresInHours] = useState<number>(24 * 30);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [newRawToken, setNewRawToken] = useState<{
    token: string;
    label: string;
    expiresAt: string | null;
  } | null>(null);

  // Revoke confirmation modal
  const [pendingRevoke, setPendingRevoke] = useState<TokenRow | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!user) {
      setDataLoading(false);
      return;
    }
    setDataLoading(true);
    setLoadError(null);
    try {
      const [tRes, lRes] = await Promise.all([api.listTokens(), api.auditLogs(30)]);
      setTokens(tRes.tokens);
      setLogs(lRes.logs);
    } catch (err) {
      setLoadError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to load MCP tokens and tool execution logs.',
      );
    } finally {
      setDataLoading(false);
    }
  }, [user]);

  const refreshLogsOnly = useCallback(async () => {
    if (!user) return;
    setRefreshingLogs(true);
    try {
      const lRes = await api.auditLogs(30);
      setLogs(lRes.logs);
      notify('Tool execution logs refreshed', 'info');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Failed to refresh logs.', 'error');
    } finally {
      setRefreshingLogs(false);
    }
  }, [user, notify]);

  useEffect(() => {
    if (!authLoading) {
      void loadAll();
    }
  }, [authLoading, loadAll]);

  async function handleMint(e: FormEvent) {
    e.preventDefault();
    const trimmed = label.trim();
    if (!trimmed) {
      setFormError('Enter a descriptive label (e.g. Claude Desktop — MacBook).');
      return;
    }
    setFormError(null);
    setCreating(true);
    try {
      const minted = await api.createToken({ label: trimmed, expiresInHours });
      // Plaintext token lives strictly in React memory until dismissed or refreshed
      setNewRawToken({
        token: minted.token,
        label: minted.label,
        expiresAt: minted.expiresAt,
      });
      setLabel('');
      const tRes = await api.listTokens();
      setTokens(tRes.tokens);
      notify('MCP bearer token created — copy it now!', 'success');
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to create token.';
      setFormError(msg);
      notify(msg, 'error');
    } finally {
      setCreating(false);
    }
  }

  async function handleConfirmRevoke() {
    if (!pendingRevoke) return;
    const target = pendingRevoke;
    setRevokingId(target.id);
    try {
      await api.revokeToken(target.id);
      setPendingRevoke(null);
      const tRes = await api.listTokens();
      setTokens(tRes.tokens);
      notify(`Revoked "${target.label}" — access disabled immediately.`, 'success');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Failed to revoke token.', 'error');
    } finally {
      setRevokingId(null);
    }
  }

  const activeTokenCount = tokens.filter((t) => getTokenStatus(t) === 'active').length;
  const revokedTokenCount = tokens.filter((t) => getTokenStatus(t) === 'revoked').length;

  const claudeSnippet = JSON.stringify(
    {
      mcpServers: {
        flavion: {
          command: 'npx',
          args: [
            '-y',
            'mcp-remote',
            snippetEndpoint,
            '--header',
            'Authorization: Bearer ${FLAVION_MCP_TOKEN}',
          ],
          env: {
            FLAVION_MCP_TOKEN: '<PASTE_YOUR_ONE_TIME_TOKEN>',
          },
        },
      },
    },
    null,
    2,
  );

  const cursorSnippet = JSON.stringify(
    {
      mcpServers: {
        flavion: {
          url: snippetEndpoint,
          headers: {
            Authorization: 'Bearer <PASTE_YOUR_ONE_TIME_TOKEN>',
          },
        },
      },
    },
    null,
    2,
  );

  const curlSnippet = `curl -sf -X POST "${snippetEndpoint}" \\
  -H "Authorization: Bearer <PASTE_YOUR_ONE_TIME_TOKEN>" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'`;

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-7">
        {/* Page Header */}
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-muted)]">
              <Terminal className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
              <span>Model Context Protocol · Streamable HTTP</span>
            </div>
            <h1 className="mt-2 font-[var(--font-fraunces)] text-2xl font-semibold tracking-tight sm:text-3xl">
              Settings &amp; MCP Access
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[var(--ink-muted)]">
              Connect Claude Desktop, MCP Inspector, or custom MCP clients to the exact same 8
              commerce tools and server-side safety policies powering Flavion Genie.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-white px-3.5 py-2 text-xs">
            <p className="font-semibold text-[var(--ink-subtle)] uppercase tracking-wide text-[10px]">
              Active Environment
            </p>
            <p className="mt-0.5 inline-flex items-center gap-1.5 font-semibold text-[var(--ink)]">
              <span
                className={`h-2 w-2 rounded-full ${isLocalActive ? 'bg-amber-600' : 'bg-[var(--safe)]'}`}
                aria-hidden="true"
              />
              {isLocalActive ? 'Local Development' : 'Production'}
            </p>
          </div>
        </header>

        {authLoading ? (
          <div className="mt-6 space-y-4">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-60 w-full" />
          </div>
        ) : !user ? (
          <div className="mt-6">
            <EmptyState
              icon={<KeyRound className="h-6 w-6" aria-hidden="true" />}
              title="Sign in to manage MCP access"
              description="Bearer tokens are strictly private and inherit your account's dietary profile, allergies, carts, and orders."
              action={
                <Link
                  href="/login"
                  className="focus-ring inline-flex min-h-[42px] items-center rounded-xl bg-[var(--brand)] px-5 text-sm font-semibold text-white hover:bg-[var(--brand-hover)]"
                >
                  Sign in
                </Link>
              }
            />
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Permission & Security Notice */}
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-[var(--safe-soft)] p-4 text-xs text-emerald-950">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--safe)]" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-[var(--safe)]">
                  Account-Scoped Access &amp; Hash-Only Storage
                </p>
                <p className="leading-relaxed">
                  Every personal MCP token authenticates strictly as{' '}
                  <strong>{user.email}</strong> — granting access to your carts, orders, addresses,
                  and saved dietary/allergen rules under your account&apos;s permissions. Only a{' '}
                  <strong>SHA-256 hash</strong> is stored in PostgreSQL; plaintext tokens are shown{' '}
                  <strong>once at creation</strong> and revocation takes effect{' '}
                  <strong>immediately</strong>.
                </p>
              </div>
            </div>

            {loadError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-[var(--danger-soft)] p-4 text-xs text-[var(--danger)]"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {loadError}
                </span>
                <Button variant="danger" size="sm" onClick={() => void loadAll()}>
                  Retry
                </Button>
              </div>
            )}

            {/* 1. Personal MCP Bearer Token Management */}
            <section
              aria-labelledby="mcp-tokens-heading"
              className="rounded-2xl border border-[var(--border)] bg-white p-5 shadow-[var(--shadow-soft)] sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2
                    id="mcp-tokens-heading"
                    className="flex items-center gap-2 text-base font-bold text-[var(--ink)]"
                  >
                    <KeyRound className="h-4.5 w-4.5 text-[var(--brand)]" aria-hidden="true" />
                    Personal MCP Bearer Tokens
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                    Create labeled tokens for external assistants. Treat tokens like passwords.
                  </p>
                </div>
                {!dataLoading && (
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span className="rounded-full bg-[var(--safe-soft)] px-2.5 py-0.5 text-[var(--safe)] tabular-nums">
                      {activeTokenCount} active
                    </span>
                    {revokedTokenCount > 0 && (
                      <span className="rounded-full bg-[var(--surface-soft)] px-2.5 py-0.5 text-[var(--ink-subtle)] tabular-nums">
                        {revokedTokenCount} revoked
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Create Token Form */}
              <form
                onSubmit={handleMint}
                className="mt-4 grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-6">
                  <label
                    htmlFor="tok-label"
                    className="block text-xs font-semibold text-[var(--ink)]"
                  >
                    Token label
                  </label>
                  <input
                    id="tok-label"
                    type="text"
                    required
                    maxLength={80}
                    value={label}
                    onChange={(e) => {
                      setLabel(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="e.g. Claude Desktop — MacBook"
                    className="focus-ring mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-control)] bg-white px-3.5 py-2 text-sm placeholder:text-[var(--ink-subtle)]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label
                    htmlFor="tok-expiry"
                    className="block text-xs font-semibold text-[var(--ink)]"
                  >
                    Expiration
                  </label>
                  <select
                    id="tok-expiry"
                    value={expiresInHours}
                    onChange={(e) => setExpiresInHours(Number(e.target.value))}
                    className="focus-ring mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-control)] bg-white px-3 py-2 text-sm"
                  >
                    {EXPIRY_OPTIONS.map((opt) => (
                      <option key={opt.hours} value={opt.hours}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <Button type="submit" disabled={creating} className="min-h-[40px] w-full">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{creating ? 'Generating…' : 'Create token'}</span>
                  </Button>
                </div>
                {formError && (
                  <p role="alert" className="text-xs font-medium text-[var(--danger)] sm:col-span-12">
                    {formError}
                  </p>
                )}
              </form>

              {/* Secure One-Time Token Reveal Banner */}
              {newRawToken && (
                <div
                  role="status"
                  className="mt-4 rounded-xl border border-amber-300 bg-[var(--warn-soft)] p-4 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <Eye className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warn)]" aria-hidden="true" />
                      <div>
                        <p className="font-bold text-amber-950">
                          Copy &ldquo;{newRawToken.label}&rdquo; now — shown once only
                        </p>
                        <p className="mt-0.5 text-amber-900">
                          For security, FLAVION only stores a SHA-256 hash. Closing this banner or
                          reloading clears the plaintext token permanently.
                          {newRawToken.expiresAt
                            ? ` Expires ${formatDateTime(newRawToken.expiresAt)}.`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNewRawToken(null)}
                      aria-label="Dismiss one-time token banner"
                      className="focus-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-amber-900 hover:bg-amber-200/60"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <code className="flex-1 overflow-x-auto rounded-lg border border-amber-300 bg-white px-3 py-2 font-mono text-xs text-[var(--ink)]">
                      {newRawToken.token}
                    </code>
                    <CopyButton
                      value={newRawToken.token}
                      label="Copy token"
                      onCopied={(m) => notify(m, 'success')}
                    />
                  </div>
                </div>
              )}

              {/* Token List */}
              <div className="mt-5">
                {dataLoading ? (
                  <div className="space-y-2.5">
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-16 w-full" />
                  </div>
                ) : tokens.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-4 py-8 text-center">
                    <KeyRound
                      className="mx-auto h-6 w-6 text-[var(--ink-subtle)]"
                      aria-hidden="true"
                    />
                    <p className="mt-2 text-sm font-semibold text-[var(--ink)]">
                      No personal MCP tokens yet
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                      Create your first token above to connect Claude Desktop or MCP Inspector.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                    {tokens.map((t) => {
                      const status = getTokenStatus(t);
                      return (
                        <li
                          key={t.id}
                          className={`flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center ${
                            status === 'revoked' ? 'bg-[var(--surface)]/70' : 'bg-white'
                          }`}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-sm font-semibold text-[var(--ink)]">
                                {t.label}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                  status === 'active'
                                    ? 'border-emerald-300 bg-[var(--safe-soft)] text-[var(--safe)]'
                                    : status === 'revoked'
                                      ? 'border-red-300 bg-[var(--danger-soft)] text-[var(--danger)]'
                                      : 'border-amber-300 bg-[var(--warn-soft)] text-[var(--warn)]'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    status === 'active'
                                      ? 'bg-[var(--safe)]'
                                      : status === 'revoked'
                                        ? 'bg-[var(--danger)]'
                                        : 'bg-[var(--warn)]'
                                  }`}
                                  aria-hidden="true"
                                />
                                {status === 'active'
                                  ? 'Active'
                                  : status === 'revoked'
                                    ? 'Revoked'
                                    : 'Expired'}
                              </span>
                              <span className="rounded bg-[var(--surface-soft)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-subtle)]">
                                {t.source}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-muted)]">
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--ink)]">
                                <Lock className="h-3 w-3 text-[var(--ink-subtle)]" aria-hidden="true" />
                                {t.tokenPrefix}••••••••
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3 text-[var(--ink-subtle)]" aria-hidden="true" />
                                Created {formatDateTime(t.createdAt)}
                              </span>
                              <span>
                                Last used:{' '}
                                <strong className="font-medium text-[var(--ink)]">
                                  {t.lastUsedAt ? formatDateTime(t.lastUsedAt) : 'Never'}
                                </strong>
                              </span>
                              {t.expiresAt && (
                                <span>
                                  {status === 'expired' ? 'Expired' : 'Expires'}{' '}
                                  {formatDateTime(t.expiresAt)}
                                </span>
                              )}
                              {t.revokedAt && (
                                <span className="text-[var(--danger)]">
                                  Revoked {formatDateTime(t.revokedAt)}
                                </span>
                              )}
                            </div>
                          </div>

                          {status !== 'revoked' && (
                            <Button
                              variant="danger"
                              size="sm"
                              disabled={revokingId === t.id}
                              onClick={() => setPendingRevoke(t)}
                              aria-label={`Revoke token ${t.label}`}
                              className="shrink-0 self-start sm:self-center"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Revoke</span>
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>

            {/* 2. Dynamic Endpoint & Connection Guides */}
            <section
              aria-labelledby="mcp-connect-heading"
              className="overflow-hidden rounded-2xl border border-[var(--border)] bg-white shadow-[var(--shadow-soft)]"
            >
              <div className="border-b border-[var(--border)] p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2
                      id="mcp-connect-heading"
                      className="flex items-center gap-2 text-base font-bold text-[var(--ink)]"
                    >
                      <Terminal className="h-4.5 w-4.5 text-[var(--brand)]" aria-hidden="true" />
                      Connection Instructions
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                      Active Streamable HTTP endpoint resolved from your current environment.
                    </p>
                  </div>
                </div>

                {/* Active endpoint bar */}
                <div className="mt-4 flex flex-col gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold tracking-wide text-[var(--ink-subtle)] uppercase">
                      Active MCP Endpoint ({isLocalActive ? 'Local Development' : 'Production'})
                    </p>
                    <code className="mt-0.5 block truncate font-mono text-xs font-semibold text-[var(--ink)]">
                      {activeEndpoint}
                    </code>
                  </div>
                  <CopyButton
                    value={activeEndpoint}
                    label="Copy endpoint"
                    onCopied={(m) => notify(m, 'success')}
                  />
                </div>

                {/* Separate Local Development vs Production comparison cards */}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    aria-pressed={envTab === 'local'}
                    onClick={() => setEnvTab('local')}
                    className={`focus-ring rounded-xl border p-3.5 text-left transition ${
                      envTab === 'local'
                        ? 'border-[var(--brand)] bg-[var(--brand-soft)]'
                        : 'border-[var(--border)] bg-white hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--ink)]">Local Development</span>
                      {isLocalActive && (
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[var(--brand)]">
                          Active now
                        </span>
                      )}
                    </div>
                    <code className="mt-1 block truncate font-mono text-[11px] text-[var(--ink-muted)]">
                      {localEndpoint}
                    </code>
                    <p className="mt-1 text-[11px] text-[var(--ink-subtle)]">
                      HTTP Streamable transport · Fastify server on port 4000.
                    </p>
                  </button>

                  <button
                    type="button"
                    aria-pressed={envTab === 'production'}
                    onClick={() => setEnvTab('production')}
                    className={`focus-ring rounded-xl border p-3.5 text-left transition ${
                      envTab === 'production'
                        ? 'border-[var(--brand)] bg-[var(--brand-soft)]'
                        : 'border-[var(--border)] bg-white hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--ink)]">Production</span>
                      {!isLocalActive && (
                        <span className="rounded-full bg-[var(--safe-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--safe)]">
                          Active now
                        </span>
                      )}
                    </div>
                    <code className="mt-1 block truncate font-mono text-[11px] text-[var(--ink-muted)]">
                      {productionEndpoint}
                    </code>
                    <p className="mt-1 text-[11px] text-[var(--ink-subtle)]">
                      HTTPS required · Configure <code className="font-mono">NEXT_PUBLIC_API_URL</code>.
                    </p>
                  </button>
                </div>
              </div>

              {/* Client Integration Tabs */}
              <div className="p-5 sm:p-6">
                <div
                  role="tablist"
                  aria-label="MCP client setup guides"
                  className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3"
                >
                    {(
                    [
                      { id: 'claude', label: 'Claude Desktop' },
                      { id: 'cursor', label: 'Cursor' },
                      { id: 'inspector', label: 'MCP Inspector' },
                      { id: 'curl', label: 'cURL Verify' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      role="tab"
                      type="button"
                      aria-selected={clientTab === tab.id}
                      onClick={() => setClientTab(tab.id)}
                      className={`focus-ring min-h-[36px] rounded-xl px-3.5 text-xs font-semibold transition ${
                        clientTab === tab.id
                          ? 'bg-[var(--ink)] text-[#faf7f2]'
                          : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {envTab === 'production' && !hasExplicitProductionUrl && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-[var(--warn-soft)] px-3.5 py-2.5 text-xs text-[var(--warn)]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p>
                      <strong>Production URL not configured.</strong> Set{' '}
                      <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">
                        NEXT_PUBLIC_API_URL
                      </code>{' '}
                      to your live HTTPS backend origin before using these snippets in production.
                      Localhost is never used as a fallback for production.
                    </p>
                  </div>
                )}

                {clientTab === 'claude' && (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-[var(--ink-muted)]">
                        Add this block to your{' '}
                        <code className="rounded bg-[var(--surface-soft)] px-1.5 py-0.5 font-mono text-[11px]">
                          claude_desktop_config.json
                        </code>{' '}
                        ({envTab === 'local' ? 'Local Dev' : 'Production'}):
                      </p>
                      <CopyButton
                        value={claudeSnippet}
                        label="Copy JSON"
                        onCopied={(m) => notify(m, 'success')}
                      />
                    </div>
                    <pre className="w-full overflow-x-auto rounded-xl bg-[var(--ink)] p-4 font-mono text-[11px] leading-relaxed text-[#f1ece3] sm:text-xs">
                      {claudeSnippet}
                    </pre>
                  </div>
                )}

                {clientTab === 'cursor' && (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-[var(--ink-muted)]">
                        Add this Streamable HTTP server to{' '}
                        <code className="rounded bg-[var(--surface-soft)] px-1.5 py-0.5 font-mono text-[11px]">
                          .cursor/mcp.json
                        </code>{' '}
                        ({envTab === 'local' ? 'Local Dev' : 'Production'}):
                      </p>
                      <CopyButton
                        value={cursorSnippet}
                        label="Copy JSON"
                        onCopied={(m) => notify(m, 'success')}
                      />
                    </div>
                    <pre className="w-full overflow-x-auto rounded-xl bg-[var(--ink)] p-4 font-mono text-[11px] leading-relaxed text-[#f1ece3] sm:text-xs">
                      {cursorSnippet}
                    </pre>
                  </div>
                )}

                {clientTab === 'inspector' && (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-[var(--ink-muted)]">
                        Launch MCP Inspector and enter these exact Streamable HTTP settings:
                      </p>
                      <CopyButton
                        value="npx @modelcontextprotocol/inspector"
                        label="Copy command"
                        onCopied={(m) => notify(m, 'success')}
                      />
                    </div>
                    <pre className="w-full overflow-x-auto rounded-xl bg-[var(--ink)] p-4 font-mono text-[11px] leading-relaxed text-[#f1ece3] sm:text-xs">
                      npx @modelcontextprotocol/inspector
                    </pre>
                    <ol className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs text-[var(--ink)]">
                      <li>
                        <strong>1. Transport Type:</strong>{' '}
                        <code className="rounded bg-white px-1.5 py-0.5 font-mono">
                          Streamable HTTP
                        </code>
                      </li>
                      <li className="flex flex-wrap items-center gap-2">
                        <span>
                          <strong>2. URL:</strong>{' '}
                          <code className="rounded bg-white px-1.5 py-0.5 font-mono">
                            {snippetEndpoint}
                          </code>
                        </span>
                      </li>
                      <li>
                        <strong>3. Header:</strong>{' '}
                        <code className="rounded bg-white px-1.5 py-0.5 font-mono">
                          Authorization: Bearer &lt;YOUR_TOKEN&gt;
                        </code>
                      </li>
                      <li>
                        <strong>4. Verify:</strong> Click <strong>Connect</strong> →{' '}
                        <strong>Tools</strong> → <strong>List Tools</strong> (all 8 tools load).
                      </li>
                    </ol>
                  </div>
                )}

                {clientTab === 'curl' && (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-[var(--ink-muted)]">
                        Verify authentication and advertised tool schemas directly from a terminal:
                      </p>
                      <CopyButton
                        value={curlSnippet}
                        label="Copy cURL"
                        onCopied={(m) => notify(m, 'success')}
                      />
                    </div>
                    <pre className="w-full overflow-x-auto rounded-xl bg-[var(--ink)] p-4 font-mono text-[11px] leading-relaxed text-[#f1ece3] sm:text-xs">
                      {curlSnippet}
                    </pre>
                  </div>
                )}
              </div>
            </section>

            {/* 3. All 8 Available MCP Tools Reference */}
            <section
              aria-labelledby="mcp-tools-heading"
              className="rounded-2xl border border-[var(--border)] bg-white p-5 shadow-[var(--shadow-soft)] sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2
                    id="mcp-tools-heading"
                    className="flex items-center gap-2 text-base font-bold text-[var(--ink)]"
                  >
                    <Wrench className="h-4.5 w-4.5 text-[var(--brand)]" aria-hidden="true" />
                    Available MCP Tools (8)
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                    Every tool validates input with Zod and enforces server-side ownership, diet,
                    allergen, and confirmation rules.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {MCP_TOOLS.map((tool) => (
                  <div
                    key={tool.name}
                    className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <code className="font-mono text-xs font-bold text-[var(--ink)]">
                          {tool.name}
                        </code>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            tool.access === 'Read-only'
                              ? 'border-emerald-200 bg-[var(--safe-soft)] text-[var(--safe)]'
                              : 'border-amber-200 bg-[var(--warn-soft)] text-[var(--warn)]'
                          }`}
                        >
                          {tool.access}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink)]">
                        {tool.summary}
                      </p>
                    </div>
                    <p className="mt-2 border-t border-[var(--border)] pt-2 text-[11px] text-[var(--ink-subtle)]">
                      {tool.note}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* 4. Recent Tool Execution Logs */}
            <section
              aria-labelledby="mcp-logs-heading"
              className="rounded-2xl border border-[var(--border)] bg-white p-5 shadow-[var(--shadow-soft)] sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    id="mcp-logs-heading"
                    className="flex items-center gap-2 text-base font-bold text-[var(--ink)]"
                  >
                    <Activity className="h-4.5 w-4.5 text-[var(--brand)]" aria-hidden="true" />
                    Recent Tool Execution Logs
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                    Sanitized real audit trail for your account (confirmation IDs and bearer tokens
                    are never logged).
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={refreshingLogs || dataLoading}
                  onClick={() => void refreshLogsOnly()}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${refreshingLogs ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Refresh</span>
                </Button>
              </div>

              {dataLoading ? (
                <div className="mt-4 space-y-2">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : logs.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-4 py-8 text-center">
                  <Activity
                    className="mx-auto h-6 w-6 text-[var(--ink-subtle)]"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-sm font-semibold text-[var(--ink)]">
                    No tool calls recorded yet
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                    Chat with Flavion Genie or connect an external MCP client to see real execution
                    logs appear here.
                  </p>
                </div>
              ) : (
                <div className="relative mt-4 overflow-x-auto">
                  <table className="relative w-full min-w-[540px] text-left text-xs">
                    <caption className="sr-only">
                      Recent MCP and REST tool executions for your account
                    </caption>
                    <thead>
                      <tr className="border-b border-[var(--border)] text-[var(--ink-subtle)]">
                        <th scope="col" className="py-2.5 pr-3 font-semibold">
                          Tool
                        </th>
                        <th scope="col" className="py-2.5 pr-3 font-semibold">
                          Channel
                        </th>
                        <th scope="col" className="py-2.5 pr-3 font-semibold">
                          Status &amp; Details
                        </th>
                        <th scope="col" className="py-2.5 pr-3 font-semibold">
                          Duration
                        </th>
                        <th scope="col" className="py-2.5 font-semibold">
                          Timestamp
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {logs.map((l) => {
                        const isSuccess = l.status === 'SUCCESS';
                        const isDenied = l.status === 'DENIED';
                        const hint = l.errorCode ? SAFE_ERROR_HINTS[l.errorCode] : null;
                        return (
                          <tr key={l.id} className="align-top">
                            <td className="py-3 pr-3 font-mono font-semibold text-[var(--ink)]">
                              {l.toolName}
                            </td>
                            <td className="py-3 pr-3">
                              <span className="rounded bg-[var(--surface-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-muted)]">
                                {l.channel}
                              </span>
                            </td>
                            <td className="py-3 pr-3">
                              <div className="space-y-1">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                    isSuccess
                                      ? 'border-emerald-200 bg-[var(--safe-soft)] text-[var(--safe)]'
                                      : isDenied
                                        ? 'border-amber-200 bg-[var(--warn-soft)] text-[var(--warn)]'
                                        : 'border-red-200 bg-[var(--danger-soft)] text-[var(--danger)]'
                                  }`}
                                >
                                  {isSuccess ? (
                                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  ) : isDenied ? (
                                    <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                                  ) : (
                                    <XCircle className="h-3 w-3" aria-hidden="true" />
                                  )}
                                  {l.errorCode ? `${l.status} · ${l.errorCode}` : l.status}
                                </span>
                                {hint && (
                                  <p className="text-[11px] text-[var(--ink-muted)]">{hint}</p>
                                )}
                              </div>
                            </td>
                            <td className="py-3 pr-3 font-medium text-[var(--ink-muted)] tabular-nums">
                              {l.durationMs}ms
                            </td>
                            <td className="py-3 whitespace-nowrap text-[var(--ink-subtle)] tabular-nums">
                              {formatDateTime(l.createdAt)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* Revoke Confirmation Dialog */}
        <ModalDialog
          open={pendingRevoke !== null}
          onClose={() => setPendingRevoke(null)}
          title="Revoke MCP token?"
        >
          <p className="text-sm text-[var(--ink-muted)]">
            Revoking{' '}
            <strong className="text-[var(--ink)]">
              &ldquo;{pendingRevoke?.label}&rdquo;
            </strong>{' '}
            takes effect <strong>immediately</strong>. Any connected Claude Desktop, MCP Inspector,
            or script using this token will receive HTTP <code className="font-mono">401</code> on
            its very next request.
          </p>
          <div className="mt-5 flex flex-wrap justify-end gap-2.5">
            <Button variant="outline" autoFocus onClick={() => setPendingRevoke(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={revokingId !== null}
              onClick={() => void handleConfirmRevoke()}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>{revokingId ? 'Revoking…' : 'Revoke immediately'}</span>
            </Button>
          </div>
        </ModalDialog>
      </div>
    </AppShell>
  );
}
