'use client';

import { motion } from 'framer-motion';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

const QUICK_PROMPTS = [
  'Spicy veg dinner under ₹300, no peanuts',
  'Light Jain lunch in Mumbai',
  'High-protein meal under ₹400',
  'Desserts under ₹150 without tree nuts',
];

export function HeroComposer() {
  const router = useRouter();
  const [prompt, setPrompt] = useState('');

  function submitPrompt(value: string) {
    const trimmed = value.trim();
    if (!trimmed) {
      router.push('/genie');
      return;
    }
    router.push(`/genie?prompt=${encodeURIComponent(trimmed)}`);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    submitPrompt(prompt);
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="mt-8 w-full max-w-2xl"
    >
      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-2 rounded-2xl border border-[var(--border-strong)] bg-white p-2 shadow-[var(--shadow-card)] sm:flex-row sm:items-center"
      >
        <div className="flex flex-1 items-center gap-2.5 px-3 py-1.5">
          <Sparkles className="h-5 w-5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
          <label htmlFor="hero-craving-input" className="sr-only">
            Describe what you want to eat
          </label>
          <input
            id="hero-craving-input"
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder='Try "spicy veg under ₹300 in 30 mins, no peanuts"'
            className="w-full bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--ink-subtle)] focus:outline-none sm:text-base"
          />
        </div>
        <button
          type="submit"
          className="focus-ring inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--brand-hover)]"
        >
          <span>Ask Genie</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>

      <div className="mt-4 flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => submitPrompt(q)}
            className="focus-ring rounded-full border border-[var(--border)] bg-white/80 px-3.5 py-1.5 text-xs font-medium text-[var(--ink-muted)] transition hover:border-[var(--brand)] hover:text-[var(--brand)]"
          >
            {q}
          </button>
        ))}
      </div>
    </motion.div>
  );
}
