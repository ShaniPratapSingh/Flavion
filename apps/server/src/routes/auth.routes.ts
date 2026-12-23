import type { FastifyInstance } from 'fastify';
import {
  ERROR_CODES,
  SESSION_COOKIE_NAME,
  createTokenSchema,
  evalTokenRequestSchema,
  evalTokenResponseSchema,
  loginRequestSchema,
  registerRequestSchema,
  uuidSchema,
} from '@twiggy/shared';
import {
  createEvalUserAndToken,
  listUserApiTokens,
  loginUser,
  mintTokenRecord,
  registerUser,
  revokeTokenByRawValue,
  revokeUserApiToken,
} from '../auth/auth-service.js';
import { extractRawToken, requireAuth } from '../auth/middleware.js';
import { getEnv } from '../config/env.js';
import { AppError } from '../errors/app-error.js';
import { getUserProfile } from '../services/profile.service.js';

function setSessionCookie(
  reply: {
    setCookie: (name: string, value: string, opts: Record<string, unknown>) => unknown;
  },
  token: string,
  expiresAt: Date,
): void {
  const env = getEnv();
  reply.setCookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  });
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/auth/register', async (request, reply) => {
    const parsed = registerRequestSchema.parse(request.body);
    const result = await registerUser(parsed);
    setSessionCookie(reply, result.sessionToken, result.expiresAt);
    const profile = await getUserProfile(result.userId);
    return reply.status(201).send({ user: profile });
  });

  app.post('/api/auth/login', async (request, reply) => {
    const parsed = loginRequestSchema.parse(request.body);
    const result = await loginUser(parsed);
    setSessionCookie(reply, result.sessionToken, result.expiresAt);
    const profile = await getUserProfile(result.userId);
    return reply.status(200).send({ user: profile });
  });

  app.post('/api/auth/logout', async (request, reply) => {
    const rawToken = extractRawToken(request);
    if (rawToken) {
      await revokeTokenByRawValue(rawToken);
    }
    reply.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return reply.status(200).send({ ok: true });
  });

  app.get('/api/auth/me', { preHandler: requireAuth }, async (request, reply) => {
    const profile = await getUserProfile(request.auth!.userId);
    return reply.status(200).send({ user: profile });
  });

  // Exact required evaluation endpoint: POST /api/eval/token -> { token }
  app.post('/api/eval/token', async (request, reply) => {
    const env = getEnv();
    if (!env.EVAL_MODE) {
      const providedKey = request.headers['x-eval-key'];
      if (!env.EVAL_API_KEY || providedKey !== env.EVAL_API_KEY) {
        throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Evaluation token endpoint is disabled.');
      }
    }

    const input = evalTokenRequestSchema.parse(request.body);
    const issued = await createEvalUserAndToken(input);
    const response = evalTokenResponseSchema.parse({ token: issued.token });
    return reply.status(200).send(response);
  });

  // User-managed API / MCP bearer tokens
  app.get('/api/tokens', { preHandler: requireAuth }, async (request, reply) => {
    const tokens = await listUserApiTokens(request.auth!.userId);
    return reply.status(200).send({ tokens });
  });

  app.post('/api/tokens', { preHandler: requireAuth }, async (request, reply) => {
    const input = createTokenSchema.parse(request.body);
    const minted = await mintTokenRecord({
      userId: request.auth!.userId,
      label: input.label,
      source: 'USER',
      scopes: ['rest:read', 'rest:write', 'mcp:read', 'mcp:write', 'orders:write'],
      expiresInHours: input.expiresInHours ?? 24 * 30,
    });
    return reply.status(201).send({
      id: minted.id,
      label: input.label,
      token: minted.token, // Returned once
      tokenPrefix: minted.tokenPrefix,
      expiresAt: minted.expiresAt?.toISOString() ?? null,
    });
  });

  app.delete('/api/tokens/:id', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const tokenId = uuidSchema.parse(id);
    await revokeUserApiToken(request.auth!.userId, tokenId);
    return reply.status(200).send({ ok: true });
  });
}
