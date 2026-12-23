import { randomUUID } from 'node:crypto';
import type { TokenSource } from '@prisma/client';
import {
  ERROR_CODES,
  type Allergen,
  type City,
  type DietType,
  type EvalTokenRequest,
  type LoginRequest,
  type RegisterRequest,
} from '@twiggy/shared';
import { getEnv } from '../config/env.js';
import { prisma } from '../db/client.js';
import { AppError } from '../errors/app-error.js';
import { getCityCenterFromDataset } from '../services/eta.service.js';
import {
  extractTokenPrefix,
  generateAccessToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from './crypto.js';

export interface AuthContext {
  userId: string;
  email: string;
  name: string;
  role: 'USER' | 'ADMIN';
  tokenId: string;
  tokenSource: TokenSource;
  scopes: string[];
}

function normalizeAllergens(allergens: Allergen[]): Allergen[] {
  return [...new Set(allergens.map((a) => a.toLowerCase() as Allergen))];
}

function hoursFromNow(hours: number): Date {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

export async function mintTokenRecord(params: {
  userId: string;
  label: string;
  source: TokenSource;
  scopes: string[];
  expiresInHours?: number;
}): Promise<{ id: string; token: string; tokenPrefix: string; expiresAt: Date | null }> {
  const prefix = params.source === 'SESSION' ? 'ses' : 'twg';
  const rawToken = generateAccessToken(prefix);
  const tokenHash = hashToken(rawToken);
  const tokenPrefix = extractTokenPrefix(rawToken);
  const expiresAt = params.expiresInHours ? hoursFromNow(params.expiresInHours) : null;

  const created = await prisma.aPIAccessToken.create({
    data: {
      userId: params.userId,
      label: params.label,
      tokenPrefix,
      tokenHash,
      source: params.source,
      scopes: params.scopes,
      expiresAt,
    },
  });

  return { id: created.id, token: rawToken, tokenPrefix, expiresAt };
}

export async function registerUser(input: RegisterRequest): Promise<{
  userId: string;
  email: string;
  name: string;
  sessionToken: string;
  expiresAt: Date;
}> {
  const env = getEnv();
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new AppError(ERROR_CODES.CONFLICT, 409, 'An account with this email already exists.');
  }

  const city: City = input.address?.city ?? input.city;
  const center = await getCityCenterFromDataset(city);
  const allergens = normalizeAllergens(input.allergens);

  const user = await prisma.user.create({
    data: {
      email: input.email,
      name: input.name,
      passwordHash: hashPassword(input.password),
      role: 'USER',
      profile: {
        create: {
          diet: input.diet,
          allergens,
          phone: input.phone ?? null,
          defaultCity: input.city,
          defaultBudget: input.defaultBudget ?? null,
        },
      },
      cart: {
        create: { currency: 'INR' },
      },
      addresses: input.address
        ? {
            create: {
              label: input.address.label,
              line1: input.address.line1,
              line2: input.address.line2 ?? null,
              city,
              pincode: input.address.pincode ?? null,
              lat: input.address.lat ?? center.lat,
              lng: input.address.lng ?? center.lng,
              isDefault: true,
            },
          }
        : {
            create: {
              label: 'Default City Center',
              line1: `${input.city} City Centre`,
              city: input.city,
              lat: center.lat,
              lng: center.lng,
              isDefault: true,
            },
          },
    },
  });

  const session = await mintTokenRecord({
    userId: user.id,
    label: 'Web Session',
    source: 'SESSION',
    scopes: ['rest:read', 'rest:write', 'mcp:read', 'mcp:write', 'orders:write'],
    expiresInHours: env.SESSION_TTL_HOURS,
  });

  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    sessionToken: session.token,
    expiresAt: session.expiresAt!,
  };
}

export async function loginUser(input: LoginRequest): Promise<{
  userId: string;
  email: string;
  name: string;
  sessionToken: string;
  expiresAt: Date;
}> {
  const env = getEnv();
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user || !verifyPassword(input.password, user.passwordHash)) {
    throw new AppError(ERROR_CODES.UNAUTHORIZED, 401, 'Invalid email or password.');
  }

  const session = await mintTokenRecord({
    userId: user.id,
    label: 'Web Session',
    source: 'SESSION',
    scopes: ['rest:read', 'rest:write', 'mcp:read', 'mcp:write', 'orders:write'],
    expiresInHours: env.SESSION_TTL_HOURS,
  });

  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    sessionToken: session.token,
    expiresAt: session.expiresAt!,
  };
}

export async function revokeTokenByRawValue(rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  await prisma.aPIAccessToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function authenticateRawToken(rawToken: string): Promise<AuthContext | null> {
  const trimmed = rawToken.trim();
  if (trimmed.length < 16) {
    return null;
  }

  const tokenHash = hashToken(trimmed);
  const record = await prisma.aPIAccessToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!record || record.revokedAt !== null) {
    return null;
  }
  if (record.expiresAt && record.expiresAt.getTime() <= Date.now()) {
    return null;
  }

  // Best-effort non-blocking lastUsedAt update
  prisma.aPIAccessToken
    .update({
      where: { id: record.id },
      data: { lastUsedAt: new Date() },
    })
    .catch(() => {});

  return {
    userId: record.user.id,
    email: record.user.email,
    name: record.user.name,
    role: record.user.role,
    tokenId: record.id,
    tokenSource: record.source,
    scopes: record.scopes,
  };
}

/**
 * Provisions a brand-new isolated eval user + profile + deterministic city-center address
 * and returns a freshly minted bearer token (stored hashed in PostgreSQL).
 */
export async function createEvalUserAndToken(input: EvalTokenRequest): Promise<{ token: string }> {
  const env = getEnv();
  const uniqueId = randomUUID();
  const email = `eval+${uniqueId}@twiggy.local`;
  const center = await getCityCenterFromDataset(input.city);
  const lat = input.lat ?? center.lat;
  const lng = input.lng ?? center.lng;
  const allergens = normalizeAllergens(input.allergens);
  const diet: DietType = input.diet;

  const user = await prisma.user.create({
    data: {
      email,
      name: input.name ?? `Eval User (${input.city})`,
      passwordHash: hashPassword(randomUUID()),
      role: 'USER',
      profile: {
        create: {
          diet,
          allergens,
          defaultCity: input.city,
          defaultBudget: input.budget ?? null,
          spicePreference: input.spicePreference ?? null,
        },
      },
      cart: {
        create: { currency: 'INR' },
      },
      addresses: {
        create: {
          label: 'Eval Delivery Location',
          line1: `${input.city} City Centre (Dataset Centroid)`,
          city: input.city,
          lat,
          lng,
          isDefault: true,
        },
      },
    },
  });

  const minted = await mintTokenRecord({
    userId: user.id,
    label: `Eval Token (${input.city})`,
    source: 'EVAL',
    scopes: ['rest:read', 'rest:write', 'mcp:read', 'mcp:write', 'orders:write'],
    expiresInHours: env.EVAL_TOKEN_TTL_HOURS,
  });

  return { token: minted.token };
}

export async function listUserApiTokens(userId: string) {
  return prisma.aPIAccessToken.findMany({
    where: { userId, source: { not: 'SESSION' } },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      label: true,
      tokenPrefix: true,
      scopes: true,
      source: true,
      expiresAt: true,
      revokedAt: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });
}

export async function revokeUserApiToken(userId: string, tokenId: string): Promise<void> {
  const updated = await prisma.aPIAccessToken.updateMany({
    where: { id: tokenId, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (updated.count === 0) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Access token not found or already revoked.');
  }
}
