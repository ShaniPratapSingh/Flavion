'use client';

import { ALLERGENS, CITIES, DIET_TYPES } from '@twiggy/shared';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { BrandLogo } from '@/components/ui';
import { api, ApiClientError } from '@/lib/api';
import { formatAllergenLabel, formatDietLabel } from '@/lib/format';

export default function SignupPage() {
  const router = useRouter();
  const { refreshUser, notify } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState<(typeof CITIES)[number]>('Bengaluru');
  const [diet, setDiet] = useState<(typeof DIET_TYPES)[number]>('veg');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState('400');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function toggleAllergen(a: string) {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await api.register({
        name: name.trim(),
        email: email.trim(),
        password,
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        city,
        diet,
        allergens,
        ...(Number(budget) > 0 ? { defaultBudget: Math.round(Number(budget)) } : {}),
      });
      await refreshUser();
      notify('Account created with dietary safety active!', 'success');
      router.push('/genie');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Unable to create account. Please check your details.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-screen flex-col items-center justify-center px-5 py-10 outline-none">
      <Link href="/" className="focus-ring mb-7 rounded-lg">
        <BrandLogo />
      </Link>

      <div className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-white p-7 shadow-[var(--shadow-card)]">
        <h1 className="font-[var(--font-fraunces)] text-2xl font-semibold tracking-tight">
          Create your Flavion account
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Set your dietary preferences and allergies once — Genie enforces them automatically.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="su-name" className="block text-xs font-semibold">
                Full name
              </label>
              <input
                id="su-name"
                type="text"
                required
                minLength={2}
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="focus-ring mt-1 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="su-phone" className="block text-xs font-semibold">
                Phone (optional)
              </label>
              <input
                id="su-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="focus-ring mt-1 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="su-email" className="block text-xs font-semibold">
              Email address
            </label>
            <input
              id="su-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="aarav@example.com"
              className="focus-ring mt-1 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="su-password" className="block text-xs font-semibold">
              Password (8+ characters)
            </label>
            <input
              id="su-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="focus-ring mt-1 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="su-city" className="block text-xs font-semibold">
                City
              </label>
              <select
                id="su-city"
                value={city}
                onChange={(e) => setCity(e.target.value as (typeof CITIES)[number])}
                className="focus-ring mt-1 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 py-2 text-sm"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="su-diet" className="block text-xs font-semibold">
                Diet
              </label>
              <select
                id="su-diet"
                value={diet}
                onChange={(e) => setDiet(e.target.value as (typeof DIET_TYPES)[number])}
                className="focus-ring mt-1 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 py-2 text-sm"
              >
                {DIET_TYPES.map((d) => (
                  <option key={d} value={d}>
                    {formatDietLabel(d)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="su-budget" className="block text-xs font-semibold">
                Budget (₹)
              </label>
              <input
                id="su-budget"
                type="number"
                min={50}
                max={50000}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="focus-ring mt-1 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <fieldset>
            <legend className="text-xs font-semibold">Allergens to block</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {ALLERGENS.map((a) => {
                const selected = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleAllergen(a)}
                    className={`focus-ring rounded-full border px-3 py-1 text-xs font-medium transition ${
                      selected
                        ? 'border-red-300 bg-[var(--danger-soft)] text-[var(--danger)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--border-control)]'
                    }`}
                  >
                    {formatAllergenLabel(a)}
                  </button>
                );
              })}
            </div>
          </fieldset>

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
            <span>{submitting ? 'Creating account…' : 'Create account'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[var(--ink-muted)]">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-[var(--brand)] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
