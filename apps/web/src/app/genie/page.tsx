'use client';

import { motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Sparkles,
  Star,
  Store,
  Trash2,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { ConversationDto, ConversationMessageDto, ToolTraceEvent } from '@twiggy/shared';
import { AppShell } from '@/components/app-shell';
import { PriceBreakdown } from '@/components/price-breakdown';
import { useApp } from '@/components/providers';
import { SafeMarkdown } from '@/components/safe-markdown';
import { CuisineImage, SpiceMeter, VegTypeBadge } from '@/components/ui';
import { api, streamGenieMessage } from '@/lib/api';
import {
  formatAllergenLabel,
  formatDietLabel,
  formatInr,
  formatToolDisplayName,
} from '@/lib/format';

const SUGGESTED_PROMPTS = [
  'Something spicy under ₹300',
  'Jain-friendly lunch',
  'High-protein dinner',
  'Vegetarian food without dairy',
  'Something arriving in 30 minutes',
];

function ToolTracePanel({
  traces,
  activeTool,
}: {
  traces: ToolTraceEvent[];
  activeTool?: string | null;
}) {
  const [open, setOpen] = useState(true);
  if (traces.length === 0 && !activeTool) return null;

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="focus-ring flex min-h-[36px] w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]"
      >
        <span className="inline-flex items-center gap-1.5">
          {activeTool ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--brand)]" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--safe)]" aria-hidden="true" />
          )}
          <span>
            {activeTool
              ? formatToolDisplayName(activeTool)
              : `${traces.length} verified MCP tool call${traces.length === 1 ? '' : 's'}`}
          </span>
        </span>
        {open ? (
          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>

      {open && (
        <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)] text-xs">
          {traces.map((t, idx) => (
            <li key={`${t.toolName}-${idx}`} className="flex items-start gap-2 px-3 py-2">
              {t.status === 'SUCCESS' ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--safe)]" aria-hidden="true" />
              ) : t.status === 'DENIED' ? (
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warn)]" aria-hidden="true" />
              ) : (
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--danger)]" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[var(--ink)]">
                    {t.toolName}
                  </span>
                  <span className="text-[11px] text-[var(--ink-subtle)] tabular-nums">
                    {t.durationMs}ms · {t.status}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{t.summary}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RichToolCards({
  traces,
  onAddToCart,
}: {
  traces: ToolTraceEvent[];
  onAddToCart: (dishId: string) => void;
}) {
  const restaurants: Array<{
    id: string;
    name: string;
    cuisine: string;
    city: string;
    rating: number;
    is_open: boolean;
    eta?: { label: string } | null;
    matching_dishes?: Array<{
      dish_id: string;
      name: string;
      price: number;
      veg_type: 'veg' | 'egg' | 'nonveg';
      jain_friendly: boolean;
      spice_level?: number;
      prep_minutes?: number;
      allergens: string[];
    }>;
  }> = [];

  interface PreviewSummary {
    restaurant?: { name?: string; city?: string };
    subtotal?: number;
    delivery_fee?: number;
    platform_fee?: number;
    tax?: number;
    total?: number;
    requires_high_value_approval?: boolean;
    eta?: { label?: string } | null;
  }

  let latestPreview: PreviewSummary | null = null;

  for (const t of traces) {
    if (t.toolName === 'search_restaurants' && t.status === 'SUCCESS' && t.result?.restaurants) {
      const list = t.result.restaurants as typeof restaurants;
      for (const r of list.slice(0, 3)) {
        restaurants.push(r);
      }
    }
    if (t.toolName === 'preview_order' && t.status === 'SUCCESS' && t.result) {
      latestPreview = t.result as unknown as PreviewSummary;
    }
  }

  if (restaurants.length === 0 && !latestPreview) return null;

  return (
    <div className="mt-3 space-y-3">
      {restaurants.length > 0 && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {restaurants.map((r) => (
            <div
              key={r.id}
              className="group overflow-hidden rounded-xl border border-[var(--border)] bg-white shadow-[var(--shadow-soft)]"
            >
              <div className="flex items-center gap-3 border-b border-[var(--border)] p-2.5">
                <CuisineImage
                  cuisine={r.cuisine}
                  alt={r.name}
                  sizes="56px"
                  className="h-14 w-14 shrink-0 rounded-lg"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/restaurants/${r.id}`}
                      className="focus-ring truncate rounded text-sm font-semibold text-[var(--ink)] hover:text-[var(--brand)]"
                    >
                      {r.name}
                    </Link>
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-900 tabular-nums">
                      <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                      {r.rating.toFixed(1)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--ink-muted)]">
                    <span>{r.cuisine}</span>
                    {r.eta && (
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="h-3 w-3 text-[var(--brand)]" aria-hidden="true" />
                        {r.eta.label}
                      </span>
                    )}
                    {!r.is_open && (
                      <span className="rounded bg-[var(--danger-soft)] px-1.5 py-0.5 font-semibold text-[var(--danger)]">
                        Closed
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {r.matching_dishes && r.matching_dishes.length > 0 && (
                <div className="divide-y divide-[var(--border)] px-3 py-1">
                  {r.matching_dishes.slice(0, 2).map((d) => (
                    <div key={d.dish_id} className="flex items-start justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--ink)]">{d.name}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <VegTypeBadge vegType={d.veg_type} jainFriendly={d.jain_friendly} />
                          <span className="text-xs font-bold tabular-nums">
                            {formatInr(d.price)}
                          </span>
                          {typeof d.spice_level === 'number' && <SpiceMeter level={d.spice_level} />}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--ink-muted)]">
                          {typeof d.prep_minutes === 'number' && <span>{d.prep_minutes}m prep</span>}
                          {d.allergens.length > 0 && (
                            <span>Allergens: {d.allergens.map(formatAllergenLabel).join(', ')}</span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!r.is_open}
                        onClick={() => onAddToCart(d.dish_id)}
                        className="focus-ring shrink-0 rounded-lg border border-[var(--brand)] bg-white px-2.5 py-1.5 text-xs font-semibold text-[var(--brand)] transition hover:bg-[var(--brand-soft)] disabled:opacity-40"
                      >
                        Add
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {latestPreview && typeof latestPreview.total === 'number' && (
        <div className="rounded-xl border border-amber-300 bg-[var(--warn-soft)] p-3.5 text-xs">
          <div className="flex items-center gap-1.5 font-bold tracking-wide text-[var(--warn)] uppercase">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Order preview — awaiting your confirmation</span>
          </div>
          {latestPreview.restaurant?.name && (
            <p className="mt-1 font-medium text-[var(--ink)]">
              {latestPreview.restaurant.name}
              {latestPreview.eta?.label ? ` · ${latestPreview.eta.label}` : ''}
            </p>
          )}
          <div className="mt-2 rounded-lg bg-white/85 p-2.5">
            <PriceBreakdown
              compact
              subtotal={latestPreview.subtotal ?? 0}
              deliveryFee={latestPreview.delivery_fee ?? 0}
              platformFee={latestPreview.platform_fee ?? 0}
              tax={latestPreview.tax ?? 0}
              total={latestPreview.total}
            />
          </div>
          {latestPreview.requires_high_value_approval && (
            <p className="mt-2 font-semibold text-amber-950">
              High-value order (&gt; ₹2,000): explicit extra approval required before placing.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function GenieWorkspaceInner() {
  const searchParams = useSearchParams();
  const { user, authLoading, addToCart, refreshCart } = useApp();
  const [conversations, setConversations] = useState<ConversationDto[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConversationMessageDto[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [streamTraces, setStreamTraces] = useState<ToolTraceEvent[]>([]);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [providerError, setProviderError] = useState<string | null>(null);
  const [loadingConvs, setLoadingConvs] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const consumedPromptRef = useRef(false);

  const loadConversation = useCallback(async (id: string) => {
    const { conversation } = await api.getConversation(id);
    setActiveId(conversation.id);
    setMessages(conversation.messages ?? []);
    setProviderError(null);
  }, []);

  const refreshConversations = useCallback(async () => {
    if (!user) return;
    setLoadingConvs(true);
    try {
      const { conversations: list } = await api.listConversations();
      setConversations(list);
      if (list[0] && !activeId) {
        await loadConversation(list[0].id);
      }
    } finally {
      setLoadingConvs(false);
    }
  }, [user, activeId, loadConversation]);

  useEffect(() => {
    if (user) {
      void refreshConversations();
    }
  }, [user, refreshConversations]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, streamText, streamTraces]);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || streaming || !user) return;

      setInput('');
      setProviderError(null);
      setStreaming(true);
      setStreamText('');
      setStreamTraces([]);
      setActiveTool(null);

      let convId = activeId;
      if (!convId) {
        const { conversation } = await api.createConversation(trimmed.slice(0, 60));
        convId = conversation.id;
        setActiveId(convId);
        setConversations((prev) => [conversation, ...prev]);
      }

      const optimisticUser: ConversationMessageDto = {
        id: `temp-${Date.now()}`,
        role: 'user',
        content: trimmed,
        metadata: null,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUser]);

      await streamGenieMessage(convId, trimmed, {
        onToolStart: (toolName) => setActiveTool(toolName),
        onToolResult: (trace) => {
          setActiveTool(null);
          setStreamTraces((prev) => [...prev, trace]);
        },
        onTextDelta: (delta) => setStreamText((prev) => prev + delta),
        onDone: ({ message }) => {
          setMessages((prev) => [...prev, message]);
          setStreamText('');
          setStreamTraces([]);
          setActiveTool(null);
          void refreshCart();
        },
        onError: (code, message) => {
          setActiveTool(null);
          setStreamText('');
          setProviderError(
            code === 'LLM_UNAVAILABLE' ? message : `Genie error (${code}): ${message}`,
          );
        },
      });

      setStreaming(false);
    },
    [activeId, streaming, user, refreshCart],
  );

  useEffect(() => {
    const initialPrompt = searchParams.get('prompt');
    if (initialPrompt && user && !consumedPromptRef.current && !loadingConvs) {
      consumedPromptRef.current = true;
      setInput(initialPrompt);
    }
  }, [searchParams, user, loadingConvs]);

  async function handleNewChat() {
    if (!user) return;
    const { conversation } = await api.createConversation();
    setConversations((prev) => [conversation, ...prev]);
    setActiveId(conversation.id);
    setMessages([]);
    setProviderError(null);
  }

  async function handleDeleteChat(id: string) {
    await api.deleteConversation(id);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) {
      setActiveId(null);
      setMessages([]);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  return (
    <AppShell>
      <div className="flex h-full min-h-[calc(100dvh-8.5rem)] flex-col lg:min-h-0">
        {/* Conversation Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-white px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
              <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold tracking-tight">Flavion Genie</h1>
              <p className="truncate text-xs text-[var(--ink-muted)]">
                {user
                  ? `${formatDietLabel(user.diet)} mode${user.allergens.length > 0 ? ` · Blocking ${user.allergens.map(formatAllergenLabel).join(', ')}` : ''} · Live /mcp`
                  : 'Sign in to start a protected food conversation'}
              </p>
            </div>
          </div>

          {user && (
            <div className="flex flex-wrap items-center gap-2">
              {conversations.length > 0 && (
                <select
                  aria-label="Conversation history"
                  value={activeId ?? ''}
                  onChange={(e) => {
                    if (e.target.value) void loadConversation(e.target.value);
                  }}
                  className="focus-ring min-h-[36px] max-w-[180px] rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium"
                >
                  {conversations.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              )}
              {activeId && (
                <button
                  type="button"
                  onClick={() => void handleDeleteChat(activeId)}
                  aria-label="Delete conversation"
                  className="focus-ring flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--ink-subtle)] hover:border-red-300 hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleNewChat()}
                className="focus-ring inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-white px-3 py-1.5 text-xs font-semibold hover:border-[var(--brand)] hover:text-[var(--brand)]"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New chat</span>
              </button>
            </div>
          )}
        </header>

        {/* Body */}
        {authLoading ? (
          <div className="flex flex-1 items-center justify-center p-8 text-sm text-[var(--ink-muted)]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[var(--brand)]" aria-hidden="true" />
            Loading Flavion Genie…
          </div>
        ) : !user ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
            <div className="mb-4 rounded-2xl bg-[var(--brand-soft)] p-4 text-[var(--brand)]">
              <Sparkles className="h-8 w-8" aria-hidden="true" />
            </div>
            <h2 className="font-[var(--font-fraunces)] text-2xl font-semibold">
              Sign in to chat with Flavion Genie
            </h2>
            <p className="mt-2 max-w-md text-sm text-[var(--ink-muted)]">
              Every conversation authenticates against <code className="font-mono">/mcp</code> with
              your private account so allergies, carts, and confirmations stay strictly isolated.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/login"
                className="focus-ring inline-flex min-h-[44px] items-center rounded-xl bg-[var(--brand)] px-5 text-sm font-semibold text-white hover:bg-[var(--brand-hover)]"
              >
                Sign in
              </Link>
              <Link
                href="/explore"
                className="focus-ring inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border-control)] bg-white px-5 text-sm font-semibold hover:bg-[var(--surface-soft)]"
              >
                Browse restaurants
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
              {messages.length === 0 && !streaming ? (
                <div className="mx-auto flex max-w-xl flex-col items-center justify-center py-8 text-center">
                  <div className="mb-4 rounded-2xl bg-[var(--brand-soft)] p-4 text-[var(--brand)]">
                    <Sparkles className="h-7 w-7" aria-hidden="true" />
                  </div>
                  <h2 className="font-[var(--font-fraunces)] text-2xl font-semibold sm:text-3xl">
                    Hello, I&apos;m Genie. What are you craving today?
                  </h2>
                  <p className="mt-2 text-sm text-[var(--ink-muted)]">
                    Tell me your taste, budget, or delivery window. I&apos;ll check real kitchens in{' '}
                    {user.defaultCity} and never place an order until you confirm.
                  </p>
                  <div className="mt-6 grid w-full gap-2.5 sm:grid-cols-2">
                    {SUGGESTED_PROMPTS.map((p, i) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => void sendMessage(p)}
                        className={`focus-ring min-h-[46px] rounded-xl border border-[var(--border-strong)] bg-white px-4 py-3 text-left text-xs font-semibold text-[var(--ink)] shadow-[var(--shadow-soft)] transition hover:border-[var(--brand)] hover:text-[var(--brand)] ${
                          i === SUGGESTED_PROMPTS.length - 1 ? 'sm:col-span-2 sm:text-center' : ''
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mx-auto max-w-3xl space-y-5">
                  {messages.map((msg) => (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm sm:max-w-[84%] ${
                          msg.role === 'user'
                            ? 'bg-[var(--ink)] text-[#faf7f2]'
                            : 'border border-[var(--border)] bg-white text-[var(--ink)] shadow-[var(--shadow-soft)]'
                        }`}
                      >
                        {msg.role === 'assistant' ? (
                          <SafeMarkdown content={msg.content} />
                        ) : (
                          <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                        )}
                        {msg.role === 'assistant' && msg.metadata?.toolCalls && (
                          <>
                            <ToolTracePanel traces={msg.metadata.toolCalls} />
                            <RichToolCards
                              traces={msg.metadata.toolCalls}
                              onAddToCart={(dishId) => void addToCart(dishId, 1)}
                            />
                          </>
                        )}
                      </div>
                    </motion.div>
                  ))}

                  {streaming && (
                    <div className="flex justify-start">
                      <div className="w-full max-w-[92%] rounded-2xl border border-[var(--border)] bg-white px-4 py-3 text-sm shadow-[var(--shadow-soft)] sm:max-w-[84%]">
                        {streamText ? (
                          <div>
                            <SafeMarkdown content={streamText} />
                            <span className="mt-1 inline-block h-3.5 w-1.5 animate-pulse bg-[var(--brand)] align-middle" />
                          </div>
                        ) : (
                          <p className="inline-flex items-center gap-2 text-xs text-[var(--ink-muted)]">
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin text-[var(--brand)]"
                              aria-hidden="true"
                            />
                            {activeTool ? formatToolDisplayName(activeTool) : 'Thinking…'}
                          </p>
                        )}
                        <ToolTracePanel traces={streamTraces} activeTool={activeTool} />
                      </div>
                    </div>
                  )}

                  {providerError && (
                    <div
                      role="alert"
                      className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-[var(--warn-soft)] p-4 text-xs text-[var(--warn)]"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <div className="space-y-2">
                        <p className="font-semibold">Genie AI Provider Unavailable</p>
                        <p className="leading-relaxed text-amber-950">{providerError}</p>
                        <Link
                          href="/explore"
                          className="focus-ring inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-soft)]"
                        >
                          <Store className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                          Continue browsing restaurants manually
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Composer (mobile-keyboard friendly) */}
            <form
              onSubmit={handleSubmit}
              className="sticky bottom-0 border-t border-[var(--border)] bg-white px-4 py-3 sm:px-6"
            >
              <div className="mx-auto flex max-w-3xl items-end gap-2.5 rounded-2xl border border-[var(--border-control)] bg-[var(--surface)] p-2">
                <label htmlFor="genie-composer" className="sr-only">
                  Message Flavion Genie
                </label>
                <textarea
                  id="genie-composer"
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage(input);
                    }
                  }}
                  placeholder="Ask Genie for dishes, check allergies, update cart, or preview an order…"
                  className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-subtle)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={streaming || !input.trim()}
                  aria-label="Send message"
                  className="focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand)] text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-45"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <p className="mx-auto mt-1.5 max-w-3xl text-center text-[11px] text-[var(--ink-subtle)]">
                Vendor text is isolated as untrusted data. Orders always require your explicit
                confirmation.
              </p>
            </form>
          </>
        )}
      </div>
    </AppShell>
  );
}

export default function GeniePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center p-8 text-sm text-[var(--ink-muted)]">
          Loading Flavion Genie…
        </div>
      }
    >
      <GenieWorkspaceInner />
    </Suspense>
  );
}
