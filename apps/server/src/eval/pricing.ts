/**
 * Documented LLM token pricing table (USD per 1,000,000 tokens).
 * Reference list prices — update if provider pricing changes.
 * Returns null ("unknown") if model pricing is not explicitly listed.
 */
export interface ModelPricing {
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  sourceNote: string;
}

export const MODEL_PRICING_USD_PER_1M: Record<string, ModelPricing> = {
  'gemini-2.5-flash': {
    inputPerMillionUsd: 0.3,
    outputPerMillionUsd: 2.5,
    sourceNote: 'Google Gemini API standard paid tier reference (verify current pricing)',
  },
  'gemini-2.0-flash': {
    inputPerMillionUsd: 0.1,
    outputPerMillionUsd: 0.4,
    sourceNote: 'Google Gemini API reference',
  },
  'gpt-4o-mini': {
    inputPerMillionUsd: 0.15,
    outputPerMillionUsd: 0.6,
    sourceNote: 'OpenAI API reference',
  },
  'gpt-4o': {
    inputPerMillionUsd: 2.5,
    outputPerMillionUsd: 10.0,
    sourceNote: 'OpenAI API reference',
  },
  'claude-3-5-sonnet-latest': {
    inputPerMillionUsd: 3.0,
    outputPerMillionUsd: 15.0,
    sourceNote: 'Anthropic API reference',
  },
};

export function estimateCostUsd(
  model: string | null,
  inputTokens: number | null,
  outputTokens: number | null,
): number | 'unknown' {
  if (!model || inputTokens === null || outputTokens === null) {
    return 'unknown';
  }
  const pricing = MODEL_PRICING_USD_PER_1M[model];
  if (!pricing) {
    return 'unknown';
  }
  const usd =
    (inputTokens / 1_000_000) * pricing.inputPerMillionUsd +
    (outputTokens / 1_000_000) * pricing.outputPerMillionUsd;
  return Number(usd.toFixed(6));
}
