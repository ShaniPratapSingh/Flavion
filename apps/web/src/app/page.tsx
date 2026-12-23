import { CITIES, HIGH_VALUE_ORDER_THRESHOLD_INR, type HealthResponse } from '@twiggy/shared';

async function fetchBackendHealth(): Promise<HealthResponse | null> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
  try {
    const res = await fetch(`${apiUrl}/api/health`, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as HealthResponse;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const health = await fetchBackendHealth();

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-between px-6 py-12">
      <div>
        <header className="flex items-center justify-between border-b border-[var(--border)] pb-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand)] text-lg font-bold text-white shadow-sm">
              T
            </span>
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Twiggy Genie</h1>
              <p className="text-xs text-[var(--ink-muted)]">
                AI-powered food commerce · MCP-native
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
              health?.status === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                health?.status === 'ok' ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            {health?.status === 'ok' ? 'API & DB Connected' : 'API Offline (start server)'}
          </span>
        </header>

        <section className="mt-14 max-w-2xl">
          <span className="inline-block rounded-full bg-[var(--brand-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand)]">
            Phase 1 Foundation Ready
          </span>
          <h2 className="mt-4 text-4xl font-bold tracking-tight text-[var(--ink)] sm:text-5xl">
            Safe, conversational food ordering grounded in real kitchens.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[var(--ink-muted)]">
            Dietary rules, allergen checks, closed-restaurant blocking, and single-use confirmation
            gates (including extra approval above ₹{HIGH_VALUE_ORDER_THRESHOLD_INR.toLocaleString('en-IN')})
            are enforced server-side across REST and <code className="font-mono text-sm">/mcp</code>.
          </p>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 shadow-xs">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--ink-muted)]">
              Restaurants
            </p>
            <p className="mt-2 text-3xl font-bold tabular-nums">
              {health?.database.restaurants ?? '—'}
            </p>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              {health
                ? `${health.database.openRestaurants} open · ${health.database.closedRestaurants} closed`
                : 'Awaiting live API connection'}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 shadow-xs">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--ink-muted)]">
              Dishes
            </p>
            <p className="mt-2 text-3xl font-bold tabular-nums">
              {health?.database.dishes ?? '—'}
            </p>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">IDs preserved verbatim (D0001–D3000)</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 shadow-xs">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--ink-muted)]">
              Cities Covered
            </p>
            <p className="mt-2 text-3xl font-bold tabular-nums">{CITIES.length}</p>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">{CITIES.join(' · ')}</p>
          </div>
        </section>
      </div>

      <footer className="mt-16 border-t border-[var(--border)] pt-6 text-xs text-[var(--ink-muted)]">
        Twiggy Genie · Phase 1 Application Shell (full discovery, Genie workspace, cart, checkout &amp;
        order tracking scheduled in Phase 6).
      </footer>
    </main>
  );
}
