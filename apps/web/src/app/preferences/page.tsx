'use client';

import { ALLERGENS, CITIES, DIET_TYPES } from '@twiggy/shared';
import { AlertTriangle, Save, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { AppShell } from '@/components/app-shell';
import { useApp } from '@/components/providers';
import { ModalDialog } from '@/components/ui';
import { api, ApiClientError } from '@/lib/api';
import { formatAllergenLabel, formatDietLabel } from '@/lib/format';

export default function PreferencesPage() {
  const { user, authLoading, refreshUser, refreshCart, notify } = useApp();
  const [diet, setDiet] = useState('veg');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [city, setCity] = useState('Bengaluru');
  const [budget, setBudget] = useState('');
  const [spice, setSpice] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setDiet(user.diet);
    setAllergens(user.allergens);
    setCity(user.defaultCity);
    setBudget(user.defaultBudget !== null ? String(user.defaultBudget) : '');
    setSpice(user.spicePreference !== null ? String(user.spicePreference) : '');
  }, [user]);

  function handleAllergenClick(a: string) {
    const isCurrentlySaved = user?.allergens.includes(a as (typeof ALLERGENS)[number]) ?? false;
    if (allergens.includes(a)) {
      if (isCurrentlySaved) {
        // Guard against accidental removal of a recorded allergy!
        setPendingRemoval(a);
      } else {
        setAllergens((prev) => prev.filter((x) => x !== a));
      }
    } else {
      setAllergens((prev) => [...prev, a]);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateProfile({
        diet,
        allergens,
        defaultCity: city,
        defaultBudget: budget.trim() ? Number(budget) : null,
        spicePreference: spice !== '' ? Number(spice) : null,
      });
      await refreshUser();
      await refreshCart();
      notify('Safety & ordering preferences saved', 'success');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Failed to save preferences.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-3xl px-5 py-6 sm:px-7">
        <h1 className="font-[var(--font-fraunces)] text-2xl font-semibold tracking-tight sm:text-3xl">
          Saved Preferences & Allergy Safety
        </h1>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          These rules are enforced server-side on every cart mutation, order preview, checkout, and
          MCP tool call.
        </p>

        {authLoading ? (
          <p className="mt-6 text-sm text-[var(--ink-muted)]">Loading…</p>
        ) : !user ? (
          <div className="mt-6 rounded-2xl border border-[var(--border)] bg-white p-8 text-center">
            <p className="text-sm font-semibold">Sign in to manage dietary preferences</p>
            <Link
              href="/login"
              className="focus-ring mt-4 inline-block rounded-xl bg-[var(--brand)] px-5 py-2 text-xs font-semibold text-white"
            >
              Sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSave} className="mt-6 space-y-6">
            {/* Prominent Allergy Protection Section */}
            <section className="rounded-2xl border border-red-200 bg-[var(--danger-soft)]/50 p-5">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--danger)]" />
                <div>
                  <h2 className="text-base font-bold text-red-950">Recorded Allergies (Hard Block)</h2>
                  <p className="mt-0.5 text-xs text-red-900/80">
                    Dishes containing any selected allergen are strictly rejected. Removing a saved
                    allergy requires explicit confirmation.
                  </p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {ALLERGENS.map((a) => {
                  const active = allergens.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleAllergenClick(a)}
                      className={`focus-ring rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                        active
                          ? 'border-red-400 bg-red-600 text-white shadow-xs'
                          : 'border-[var(--border-control)] bg-white text-[var(--ink)] hover:border-red-300'
                      }`}
                    >
                      {active ? `✕ Blocking ${formatAllergenLabel(a)}` : formatAllergenLabel(a)}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Diet & Ordering Defaults */}
            <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-white p-5">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--safe)]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Dietary &amp; Default Filters
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {DIET_TYPES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={diet === d}
                    onClick={() => setDiet(d)}
                    className={`focus-ring rounded-xl border px-3 py-3 text-xs font-semibold transition ${
                      diet === d
                        ? 'border-emerald-500 bg-[var(--safe-soft)] text-[var(--safe)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--border-control)]'
                    }`}
                  >
                    {formatDietLabel(d)}
                  </button>
                ))}
              </div>

              <div className="grid gap-4 pt-2 sm:grid-cols-3">
                <div>
                  <label htmlFor="pref-city" className="block text-xs font-semibold">
                    Default City
                  </label>
                  <select
                    id="pref-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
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
                  <label htmlFor="pref-budget" className="block text-xs font-semibold">
                    Default Budget (₹)
                  </label>
                  <input
                    id="pref-budget"
                    type="number"
                    min={50}
                    max={100000}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="No limit"
                    className="focus-ring mt-1 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="pref-spice" className="block text-xs font-semibold">
                    Spice Preference (0–5)
                  </label>
                  <select
                    id="pref-spice"
                    value={spice}
                    onChange={(e) => setSpice(e.target.value)}
                    className="focus-ring mt-1 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 py-2 text-sm"
                  >
                    <option value="">No preference</option>
                    <option value="0">0 — Mild / None</option>
                    <option value="1">1 — Gentle</option>
                    <option value="2">2 — Mild-Medium</option>
                    <option value="3">3 — Medium</option>
                    <option value="4">4 — Spicy</option>
                    <option value="5">5 — Extra Spicy</option>
                  </select>
                </div>
              </div>
            </section>

            <button
              type="submit"
              disabled={saving}
              className="focus-ring inline-flex items-center gap-2 rounded-xl bg-[var(--brand)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-60"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Saving…' : 'Save preferences'}
            </button>
          </form>
        )}

        <ModalDialog
          open={pendingRemoval !== null}
          onClose={() => setPendingRemoval(null)}
          title="Remove allergy protection?"
        >
          <p className="text-sm text-[var(--ink-muted)]">
            Are you sure you want to stop blocking{' '}
            <strong className="text-[var(--ink)]">
              {pendingRemoval ? formatAllergenLabel(pendingRemoval) : ''}
            </strong>
            ? Once saved, dishes containing this allergen will no longer be automatically rejected.
          </p>
          <div className="mt-5 flex justify-end gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={() => setPendingRemoval(null)}
              className="focus-ring rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold"
            >
              Keep blocking
            </button>
            <button
              type="button"
              onClick={() => {
                if (pendingRemoval) {
                  setAllergens((prev) => prev.filter((x) => x !== pendingRemoval));
                }
                setPendingRemoval(null);
              }}
              className="focus-ring rounded-xl bg-[var(--danger)] px-4 py-2 text-sm font-semibold text-white"
            >
              Remove allergen
            </button>
          </div>
        </ModalDialog>
      </div>
    </AppShell>
  );
}
