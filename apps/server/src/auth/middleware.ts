import type { FastifyReply, FastifyRequest } from 'fastify';
import { ERROR_CODES, SESSION_COOKIE_NAME } from '@twiggy/shared';
import { AppError } from '../errors/app-error.js';
import { authenticateRawToken, type AuthContext } from './auth-service.js';

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthContext;
    rawToken?: string;
  }
}

export function extractRawToken(request: FastifyRequest): string | null {
  const authHeader = request.headers.authorization;
  if (typeof authHeader === 'string') {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]) {
      return match[1].trim();
    }
    return ''; // Explicit malformed Authorization header
  }

  const cookieToken = request.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }

  return null;
}

export async function requireAuth(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  const rawToken = extractRawToken(request);
  if (rawToken === null) {
    throw new AppError(
      ERROR_CODES.UNAUTHORIZED,
      401,
      'Authentication required. Provide a valid Bearer token or session cookie.',
    );
  }
  if (rawToken === '') {
    throw new AppError(ERROR_CODES.UNAUTHORIZED, 401, 'Malformed Authorization header.');
  }

  const auth = await authenticateRawToken(rawToken);
  if (!auth) {
    throw new AppError(ERROR_CODES.UNAUTHORIZED, 401, 'Invalid, expired, or revoked access token.');
  }

  request.auth = auth;
  request.rawToken = rawToken;
}

export async function optionalAuth(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  const rawToken = extractRawToken(request);
  if (!rawToken) {
    return;
  }
  const auth = await authenticateRawToken(rawToken);
  if (auth) {
    request.auth = auth;
    request.rawToken = rawToken;
  }
}
