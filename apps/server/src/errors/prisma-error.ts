import { Prisma } from '@prisma/client';

export interface ClassifiedDatabaseError {
  code: string;
  reason: string;
  clientMessage: string;
  statusCode: 503;
}

const KNOWN_DB_CODES: Record<string, { reason: string; clientMessage: string }> = {
  P1000: {
    reason: 'Database authentication failed (check DATABASE_URL credentials).',
    clientMessage: 'Database authentication failed. Please check server configuration.',
  },
  P1001: {
    reason: 'Database server unreachable (check host, network, or SSL mode).',
    clientMessage: 'Database is currently unreachable. Please try again shortly.',
  },
  P1002: {
    reason: 'Database connection timed out.',
    clientMessage: 'Database connection timed out. Please try again shortly.',
  },
  P1003: {
    reason: 'Target database does not exist.',
    clientMessage: 'Database is unavailable. Please contact support.',
  },
  P1011: {
    reason: 'TLS/SSL error opening database connection (verify sslmode=require).',
    clientMessage: 'Database secure connection failed. Please contact support.',
  },
  P1017: {
    reason: 'Database server closed the connection unexpectedly.',
    clientMessage: 'Database connection was interrupted. Please try again.',
  },
  P2021: {
    reason: 'Required database table is missing — run prisma migrate deploy.',
    clientMessage: 'Database schema is not initialized yet. Please run migrations.',
  },
  P2022: {
    reason: 'Required database column is missing — run prisma migrate deploy.',
    clientMessage: 'Database schema is out of date. Please run migrations.',
  },
};

/**
 * Classifies Prisma connection and schema errors into safe, non-sensitive operator
 * diagnostics without ever exposing DATABASE_URL, credentials, hostnames, or SQL text.
 */
export function classifyDatabaseError(err: unknown): ClassifiedDatabaseError | null {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const known = KNOWN_DB_CODES[err.code];
    if (known) {
      return {
        code: err.code,
        reason: known.reason,
        clientMessage: known.clientMessage,
        statusCode: 503,
      };
    }
    return null;
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    const code = err.errorCode && KNOWN_DB_CODES[err.errorCode] ? err.errorCode : 'DB_INIT_ERROR';
    const known = err.errorCode ? KNOWN_DB_CODES[err.errorCode] : undefined;
    return {
      code,
      reason:
        known?.reason ??
        'Prisma client failed to initialize database connection (check DATABASE_URL and PostgreSQL status).',
      clientMessage:
        known?.clientMessage ?? 'Database is currently unavailable. Please try again shortly.',
      statusCode: 503,
    };
  }

  if (err instanceof Prisma.PrismaClientRustPanicError) {
    return {
      code: 'DB_PANIC',
      reason: 'Prisma query engine encountered a fatal error.',
      clientMessage: 'Database service error. Please try again shortly.',
      statusCode: 503,
    };
  }

  return null;
}
