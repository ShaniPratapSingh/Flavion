'use client';

import { CITIES } from '@twiggy/shared';
import { MapPin, Plus, Save, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { AppShell } from '@/components/app-shell';
import { useApp } from '@/components/providers';
import { api, ApiClientError } from '@/lib/api';

export default function ProfilePage() {
  const { user, authLoading, refreshUser, notify } = useApp();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const [label, setLabel] = useState('Work');
  const [line1, setLine1] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [addingAddr, setAddingAddr] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setPhone(user.phone ?? '');
    setCity(user.defaultCity);
  }, [user]);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateProfile({ name: name.trim(), phone: phone.trim() || null });
      await refreshUser();
      notify('Profile updated', 'success');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Failed to update profile.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function addAddress(e: FormEvent) {
    e.preventDefault();
    setAddingAddr(true);
    try {
      await api.createAddress({
        label: label.trim(),
        line1: line1.trim(),
        city,
        ...(lat.trim() && lng.trim() ? { lat: Number(lat), lng: Number(lng) } : {}),
        isDefault: true,
      });
      setLine1('');
      setLat('');
      setLng('');
      await refreshUser();
      notify('Delivery address saved', 'success');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Could not add address.', 'error');
    } finally {
      setAddingAddr(false);
    }
  }

  async function deleteAddr(id: string) {
    try {
      await api.deleteAddress(id);
      await refreshUser();
      notify('Address removed', 'info');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Could not delete address.', 'error');
    }
  }

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-3xl px-5 py-6 sm:px-7">
        <h1 className="font-[var(--font-fraunces)] text-2xl font-semibold tracking-tight sm:text-3xl">
          Profile &amp; Delivery Addresses
        </h1>

        {authLoading ? (
          <p className="mt-6 text-sm text-[var(--ink-muted)]">Loading…</p>
        ) : !user ? (
          <div className="mt-6 rounded-2xl border border-[var(--border)] bg-white p-8 text-center">
            <p className="text-sm font-semibold">Sign in to manage your profile</p>
            <Link
              href="/login"
              className="focus-ring mt-4 inline-block rounded-xl bg-[var(--brand)] px-5 py-2 text-xs font-semibold text-white"
            >
              Sign in
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            <form
              onSubmit={saveProfile}
              className="space-y-4 rounded-2xl border border-[var(--border)] bg-white p-5"
            >
              <h2 className="text-sm font-bold">Account Details</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="pf-name" className="block text-xs font-semibold">
                    Full name
                  </label>
                  <input
                    id="pf-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="focus-ring mt-1 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pf-phone" className="block text-xs font-semibold">
                    Phone
                  </label>
                  <input
                    id="pf-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="focus-ring mt-1 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="pf-email" className="block text-xs font-semibold">
                  Email
                </label>
                <input
                  id="pf-email"
                  disabled
                  value={user.email}
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-2 text-sm text-[var(--ink-muted)]"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="focus-ring inline-flex items-center gap-2 rounded-xl bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? 'Saving…' : 'Save profile'}
              </button>
            </form>

            <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-white p-5">
              <h2 className="text-sm font-bold">Saved Addresses</h2>
              <ul className="space-y-2.5">
                {user.addresses.map((addr) => (
                  <li
                    key={addr.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
                  >
                    <div className="flex items-start gap-2.5 text-sm">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]" />
                      <div>
                        <p className="font-semibold">
                          {addr.label}{' '}
                          {addr.isDefault && (
                            <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              Default
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)]">
                          {addr.line1}, {addr.city}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-[var(--ink-subtle)]">
                          {addr.lat.toFixed(4)}, {addr.lng.toFixed(4)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteAddr(addr.id)}
                      aria-label={`Delete ${addr.label}`}
                      className="focus-ring rounded-lg p-1.5 text-[var(--ink-subtle)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>

              <form onSubmit={addAddress} className="space-y-3 border-t border-[var(--border)] pt-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                  Add new address
                </h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    required
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Label (Home / Work)"
                    aria-label="Address label"
                    className="focus-ring rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 py-2 text-sm"
                  />
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    aria-label="City"
                    className="focus-ring rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 py-2 text-sm"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    minLength={3}
                    value={line1}
                    onChange={(e) => setLine1(e.target.value)}
                    placeholder="Street / building"
                    aria-label="Street address"
                    className="focus-ring rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="number"
                    step="any"
                    value={lat}
                    onChange={(e) => setLat(e.target.value)}
                    placeholder="Latitude (optional — auto city centre)"
                    aria-label="Latitude"
                    className="focus-ring rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"
                  />
                  <input
                    type="number"
                    step="any"
                    value={lng}
                    onChange={(e) => setLng(e.target.value)}
                    placeholder="Longitude (optional — auto city centre)"
                    aria-label="Longitude"
                    className="focus-ring rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={addingAddr}
                  className="focus-ring inline-flex items-center gap-1.5 rounded-xl bg-[var(--ink)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {addingAddr ? 'Adding…' : 'Add address'}
                </button>
              </form>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
