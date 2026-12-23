'use client';

import { Copy, KeyRound, Plus, Terminal, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AppShell } from '@/components/app-shell';
import { useApp } from '@/components/providers';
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

export default function SettingsPage() {
  const { user, authLoading, notify } = useApp();
  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [label, setLabel] = useState('MCP Client');
  const [newRawToken, setNewRawToken] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const [tRes, lRes] = await Promise.all([api.listTokens(), api.auditLogs(20)]);
    setTokens(tRes.tokens);
    setLogs(lRes.logs);
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleMint(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const minted = await api.createToken({ label: label.trim() });
      setNewRawToken(minted.token);
      await load();
      notify('MCP bearer token created — copy it now!', 'success');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Failed to create token.', 'error');
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: string) {
    try {
      await api.revokeToken(id);
      await load();
      notify('Token revoked immediately', 'info');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Failed to revoke token.', 'error');
    }
  }

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-4xl px-5 py-6 sm:px-7">
        <h1 className="font-[var(--font-fraunces)] text-2xl font-semibold tracking-tight sm:text-3xl">
          Settings &amp; MCP Access
        </h1>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          Manage bearer tokens for Claude Desktop, MCP Inspector, or automated clients connecting to{' '}
          <code className="font-mono">/mcp</code>.
        </p>

        {authLoading ? (
          <p className="mt-6 text-sm text-[var(--ink-muted)]">Loading…</p>
        ) : !user ? (
          <div className="mt-6 rounded-2xl border border-[var(--border)] bg-white p-8 text-center">
            <p className="text-sm font-semibold">Sign in to manage MCP tokens</p>
            <Link
              href="/login"
              className="focus-ring mt-4 inline-block rounded-xl bg-[var(--brand)] px-5 py-2 text-xs font-semibold text-white"
            >
              Sign in
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Mint MCP token */}
            <section className="rounded-2xl border border-[var(--border)] bg-white p-5">
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <KeyRound className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
                Personal MCP Bearer Tokens
              </h2>

              <form onSubmit={handleMint} className="mt-3 flex flex-col gap-2.5 sm:flex-row">
                <label htmlFor="tok-label" className="sr-only">
                  Token label
                </label>
                <input
                  id="tok-label"
                  required
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Label (e.g. Claude Desktop)"
                  className="focus-ring flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={creating}
                  className="focus-ring inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {creating ? 'Generating…' : 'Create token'}
                </button>
              </form>

              {newRawToken && (
                <div className="mt-4 rounded-xl border border-emerald-200 bg-[var(--safe-soft)] p-3.5 text-xs">
                  <p className="font-semibold text-[var(--safe)]">
                    Copy this token now — it will not be shown again:
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <code className="flex-1 overflow-x-auto rounded-lg bg-white px-3 py-2 font-mono text-[11px] text-[var(--ink)]">
                      {newRawToken}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(newRawToken);
                        notify('Token copied to clipboard', 'success');
                      }}
                      className="focus-ring inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-2 font-semibold text-[var(--safe)]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </button>
                  </div>
                </div>
              )}

              <ul className="mt-4 divide-y divide-[var(--border)]">
                {tokens.length === 0 ? (
                  <li className="py-3 text-xs text-[var(--ink-muted)]">
                    No personal MCP tokens created yet.
                  </li>
                ) : (
                  tokens.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between gap-3 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[var(--ink)]">
                          {t.label}{' '}
                          {t.revokedAt && (
                            <span className="ml-1 rounded bg-red-100 px-1.5 py-0.5 text-[10px] text-[var(--danger)]">
                              Revoked
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[var(--ink-subtle)]">
                          {t.tokenPrefix}… · {t.source} · {formatDateTime(t.createdAt)}
                        </p>
                      </div>
                      {!t.revokedAt && (
                        <button
                          type="button"
                          onClick={() => void handleRevoke(t.id)}
                          aria-label={`Revoke ${t.label}`}
                          className="focus-ring rounded-lg p-1.5 text-[var(--ink-subtle)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  ))
                )}
              </ul>
            </section>

            {/* MCP Config Snippet */}
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--ink)] p-5 text-[#fbf8f3]">
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <Terminal className="h-4 w-4 text-[#ff9f7d]" aria-hidden="true" />
                Connect External MCP Client (Streamable HTTP)
              </h2>
              <pre className="mt-3 overflow-x-auto rounded-xl bg-black/40 p-4 font-mono text-[11px] leading-relaxed text-[#f3efe8]">
                {`Endpoint: http://localhost:4000/mcp
Transport: Streamable HTTP
Header:    Authorization: Bearer <YOUR_TOKEN>`}
              </pre>
            </section>

            {/* Recent Tool Audit Logs */}
            <section className="rounded-2xl border border-[var(--border)] bg-white p-5">
              <h2 className="text-sm font-bold">Recent Tool Executions</h2>
              {logs.length === 0 ? (
                <p className="mt-2 text-xs text-[var(--ink-muted)]">
                  No tool calls logged for your account yet.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] text-[var(--ink-subtle)]">
                        <th className="py-2 pr-3 font-medium">Tool</th>
                        <th className="py-2 pr-3 font-medium">Status</th>
                        <th className="py-2 pr-3 font-medium">Duration</th>
                        <th className="py-2 font-medium">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {logs.map((l) => (
                        <tr key={l.id}>
                          <td className="py-2 pr-3 font-mono font-medium">{l.toolName}</td>
                          <td className="py-2 pr-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                l.status === 'SUCCESS'
                                  ? 'bg-[var(--safe-soft)] text-[var(--safe)]'
                                  : l.status === 'DENIED'
                                    ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                                    : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                              }`}
                            >
                              {l.errorCode ? `${l.status} (${l.errorCode})` : l.status}
                            </span>
                          </td>
                          <td className="py-2 pr-3 tabular-nums text-[var(--ink-muted)]">
                            {l.durationMs}ms
                          </td>
                          <td className="py-2 text-[var(--ink-subtle)]">
                            {formatDateTime(l.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
