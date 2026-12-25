'use client';

import { ArrowRight, KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { BrandLogo } from '@/components/ui';
import { api, ApiClientError } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser, notify } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await api.login({ email: email.trim(), password });
      await refreshUser();
      notify('Welcome back!', 'success');
      router.push('/genie');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Unable to sign in. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-screen flex-col items-center justify-center px-5 py-12 outline-none">
      <Link href="/" className="focus-ring mb-8 rounded-lg">
        <BrandLogo />
      </Link>

      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-white p-7 shadow-[var(--shadow-card)]">
        <h1 className="font-[var(--font-fraunces)] text-2xl font-semibold tracking-tight">
          Sign in to Flavion
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Access your dietary profile, live cart, order tracking, and Genie AI.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-[var(--ink)]">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="focus-ring mt-1.5 min-h-[42px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-[var(--ink)]"
            >
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="focus-ring mt-1.5 min-h-[42px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 py-2.5 text-sm"
            />
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]"
            >
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="focus-ring inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-60"
          >
            <span>{submitting ? 'Signing in…' : 'Sign in'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs text-[var(--ink-muted)]">
              <p className="flex items-center gap-1 font-semibold text-[var(--ink)]">
                <KeyRound className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                Seeded demo account
              </p>
              <p className="mt-0.5 font-mono text-[11px]">demo@twiggy.local</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEmail('demo@twiggy.local');
                setPassword('TwiggyDemo!2026');
              }}
              className="focus-ring rounded-lg border border-[var(--border-strong)] bg-white px-2.5 py-1.5 text-xs font-semibold hover:border-[var(--brand)] hover:text-[var(--brand)]"
            >
              Fill credentials
            </button>
          </div>
        </div>

        <p className="mt-5 text-center text-xs text-[var(--ink-muted)]">
          New to Flavion?{' '}
          <Link href="/signup" className="focus-ring rounded font-semibold text-[var(--brand)] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </main>
  );
}
