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
    reason:
      'Database server unreachable (verify PostgreSQL is running, Render region matches for Internal URL, or use External URL with ?sslmode=require).',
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
    reason: 'TLS/SSL error opening database connection (verify ?sslmode=require).',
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

function diagnoseDatabaseUrlShape(rawUrl: string | undefined): {
  code: string;
  reason: string;
} | null {
  if (!rawUrl || rawUrl.trim().length === 0) {
    return {
      code: 'DATABASE_URL_MISSING',
      reason: 'DATABASE_URL environment variable is empty or missing.',
    };
  }

  const trimmed = rawUrl.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return {
      code: 'INVALID_DATABASE_URL',
      reason:
        'DATABASE_URL has surrounding quotes — remove quotes in Render Environment settings.',
    };
  }

  if (/^DATABASE_URL\s*=/i.test(trimmed)) {
    return {
      code: 'INVALID_DATABASE_URL',
      reason:
        'DATABASE_URL value starts with "DATABASE_URL=" — paste only the postgresql://... URL.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      code: 'INVALID_DATABASE_URL',
      reason: 'DATABASE_URL is not a valid URL (expected postgresql://user:pass@host:port/db).',
    };
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    return {
      code: 'INVALID_DATABASE_URL',
      reason: 'DATABASE_URL must start with postgresql:// or postgres://.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    process.env.NODE_ENV === 'production' &&
    (host === 'localhost' || host === '127.0.0.1' || host === '::1')
  ) {
    return {
      code: 'LOCALHOST_DATABASE_URL',
      reason:
        'DATABASE_URL points to localhost/127.0.0.1 — replace with your hosted Render/Neon/Supabase PostgreSQL URL.',
    };
  }

  return null;
}

function inferCodeFromMessage(message: string): string | null {
  if (/authentication failed/i.test(message)) return 'P1000';
  if (/can't reach database server/i.test(message)) return 'P1001';
  if (/timed out/i.test(message)) return 'P1002';
  if (/database .* does not exist/i.test(message)) return 'P1003';
  if (/error opening a tls connection|ssl/i.test(message)) return 'P1011';
  if (/server has closed the connection/i.test(message)) return 'P1017';
  if (/does not exist in the current database/i.test(message)) return 'P2021';
  return null;
}

/**
 * Classifies Prisma connection and schema errors into safe, non-sensitive operator
 * diagnostics without ever exposing DATABASE_URL, credentials, hostnames, or SQL text.
 */
export function classifyDatabaseError(
  err: unknown,
  databaseUrl: string | undefined = process.env.DATABASE_URL,
): ClassifiedDatabaseError | null {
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
    const shapeIssue = diagnoseDatabaseUrlShape(databaseUrl);
    if (shapeIssue) {
      return {
        code: shapeIssue.code,
        reason: shapeIssue.reason,
        clientMessage: 'Database configuration is invalid. Please check server environment settings.',
        statusCode: 503,
      };
    }

    const inferredCode =
      (err.errorCode && KNOWN_DB_CODES[err.errorCode] ? err.errorCode : null) ??
      inferCodeFromMessage(err.message);
    const known = inferredCode ? KNOWN_DB_CODES[inferredCode] : undefined;

    return {
      code: inferredCode ?? 'DB_INIT_ERROR',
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
