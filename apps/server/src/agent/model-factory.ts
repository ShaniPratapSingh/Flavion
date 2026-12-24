import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel } from 'ai';
import { ERROR_CODES } from '@twiggy/shared';
import { getEnv } from '../config/env.js';
import { AppError } from '../errors/app-error.js';

export interface ResolvedAiConfig {
  provider: 'google' | 'openai' | 'anthropic';
  model: string;
  apiKey: string;
}

export function resolveAiConfig(): ResolvedAiConfig | null {
  const env = getEnv();
  const rawProvider = (env.AI_PROVIDER || env.LLM_PROVIDER || 'google').trim().toLowerCase();
  const apiKey = (env.AI_API_KEY || env.LLM_API_KEY || '').trim();
  if (!apiKey) {
    return null;
  }

  if (rawProvider === 'google' || rawProvider === 'gemini') {
    return {
      provider: 'google',
      model: (env.AI_MODEL || env.LLM_MODEL || 'gemini-3.5-flash-lite').trim(),
      apiKey,
    };
  }
  if (rawProvider === 'openai') {
    return {
      provider: 'openai',
      model: (env.AI_MODEL || env.LLM_MODEL || 'gpt-4o-mini').trim(),
      apiKey,
    };
  }
  if (rawProvider === 'anthropic') {
    return {
      provider: 'anthropic',
      model: (env.AI_MODEL || env.LLM_MODEL || 'claude-3-5-sonnet-latest').trim(),
      apiKey,
    };
  }
  return null;
}

export function createLanguageModelFromEnv(): LanguageModel {
  const config = resolveAiConfig();
  if (!config) {
    throw new AppError(
      ERROR_CODES.LLM_UNAVAILABLE,
      503,
      'Genie AI is currently unavailable because no LLM provider API key is configured on the server (set AI_PROVIDER, AI_MODEL, and AI_API_KEY). You can continue browsing restaurants, managing your cart, and placing orders manually.',
    );
  }

  switch (config.provider) {
    case 'google': {
      const google = createGoogleGenerativeAI({ apiKey: config.apiKey });
      return google(config.model);
    }
    case 'openai': {
      const openai = createOpenAI({ apiKey: config.apiKey });
      return openai(config.model);
    }
    case 'anthropic': {
      const anthropic = createAnthropic({ apiKey: config.apiKey });
      return anthropic(config.model);
    }
  }
}
