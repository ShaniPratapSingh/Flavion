import 'dotenv/config';
import { z } from 'zod';
import {
  CONFIRMATION_TTL_MINUTES,
  DEFAULT_DELIVERY_FEE_INR,
  DEFAULT_ETA_AVG_SPEED_KMH,
  DEFAULT_ETA_PICKUP_BUFFER_MIN,
  DEFAULT_ETA_ROAD_FACTOR,
  DEFAULT_PLATFORM_FEE_INR,
  DEFAULT_TAX_RATE,
  FREE_DELIVERY_THRESHOLD_INR,
} from '@twiggy/shared';

const DEV_JWT_FALLBACK = 'dev-only-change-in-production-32chars-minimum';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    HOST: z.string().default('0.0.0.0'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    FRONTEND_ORIGIN: z.string().default('http://localhost:3000'),
    JWT_SECRET: z.string().min(16).default(DEV_JWT_FALLBACK),
    EVAL_MODE: z
      .string()
      .transform((v) => v === 'true')
      .default('true'),
    EVAL_API_KEY: z.string().optional(),
    EVAL_TOKEN_TTL_HOURS: z.coerce.number().int().positive().default(24),
    SESSION_TTL_HOURS: z.coerce.number().int().positive().default(72),
    ETA_ROAD_FACTOR: z.coerce.number().positive().default(DEFAULT_ETA_ROAD_FACTOR),
    ETA_AVG_SPEED_KMH: z.coerce.number().positive().default(DEFAULT_ETA_AVG_SPEED_KMH),
    ETA_PICKUP_BUFFER_MIN: z.coerce
      .number()
      .int()
      .nonnegative()
      .default(DEFAULT_ETA_PICKUP_BUFFER_MIN),
    DELIVERY_FEE_INR: z.coerce.number().int().nonnegative().default(DEFAULT_DELIVERY_FEE_INR),
    PLATFORM_FEE_INR: z.coerce.number().int().nonnegative().default(DEFAULT_PLATFORM_FEE_INR),
    FREE_DELIVERY_THRESHOLD_INR: z.coerce
      .number()
      .int()
      .nonnegative()
      .default(FREE_DELIVERY_THRESHOLD_INR),
    TAX_RATE: z.coerce.number().min(0).max(0.5).default(DEFAULT_TAX_RATE),
    CONFIRMATION_TTL_MINUTES: z.coerce.number().int().positive().default(CONFIRMATION_TTL_MINUTES),
    ORDER_SIMULATOR_ENABLED: z
      .string()
      .transform((v) => v === 'true')
      .default('true'),
    ORDER_SIMULATOR_STEP_MS: z.coerce.number().int().positive().default(15000),
    AI_PROVIDER: z.enum(['google', 'gemini', 'openai', 'anthropic', '']).optional(),
    AI_MODEL: z.string().optional(),
    AI_API_KEY: z.string().optional(),
    LLM_PROVIDER: z.enum(['google', 'gemini', 'openai', 'anthropic', '']).optional(),
    LLM_MODEL: z.string().optional(),
    LLM_API_KEY: z.string().optional(),
    MCP_SERVER_URL: z.string().url().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production' && data.JWT_SECRET === DEV_JWT_FALLBACK) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message: 'Production requires a strong custom JWT_SECRET (cannot use dev default).',
      });
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    const parsed = envSchema.safeParse(process.env);
    if (!parsed.success) {
      throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
    }
    cachedEnv = parsed.data;
  }
  return cachedEnv;
}

export function resetEnvCacheForTest(): void {
  cachedEnv = null;
}
