import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/db/client.js';
import { classifyDatabaseError } from '../src/errors/prisma-error.js';

const REQUIRED_TABLES = [
  'users',
  'user_profiles',
  'addresses',
  'restaurants',
  'dishes',
  'carts',
  'cart_items',
  'orders',
  'order_items',
  'order_status_events',
  'order_confirmations',
  'api_access_tokens',
  'conversations',
  'conversation_messages',
  'tool_execution_logs',
];

function extractCookieHeader(setCookie: string | string[] | undefined): string {
  const first = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  if (!first) return '';
  return first.split(';')[0] ?? '';
}

describe('Auth & Database Diagnostic Suite', () => {
  let app: FastifyInstance;
  const createdEmails: string[] = [];

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    if (createdEmails.length > 0) {
      await prisma.user.deleteMany({ where: { email: { in: createdEmails } } });
    }
    await app.close();
  });

  it('verifies PostgreSQL connectivity, required tables, and /api/health', async () => {
    const ping = await prisma.$queryRaw<Array<{ ok: number }>>`SELECT 1 AS ok`;
    expect(ping[0]?.ok).toBe(1);

    const rows = await prisma.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public'
    `;
    const tableSet = new Set(rows.map((r) => r.tablename));
    for (const table of REQUIRED_TABLES) {
      expect(tableSet.has(table), `Missing required table: public.${table}`).toBe(true);
    }

    const healthRes = await app.inject({ method: 'GET', url: '/api/health' });
    expect(healthRes.statusCode).toBe(200);
    const body = healthRes.json();
    expect(body.status).toBe('ok');
    expect(body.database.connected).toBe(true);
    expect(body.database.restaurants).toBe(120);
    expect(body.database.dishes).toBe(3000);
  });

  it('classifies Prisma connection and schema-missing errors safely as 503 without leaking secrets', () => {
    const missingTableErr = new Prisma.PrismaClientKnownRequestError(
      'The table `public.users` does not exist in postgresql://secret:pass@host/db',
      { code: 'P2021', clientVersion: '6.5.0' },
    );
    const classifiedP2021 = classifyDatabaseError(missingTableErr);
    expect(classifiedP2021).not.toBeNull();
    expect(classifiedP2021?.code).toBe('P2021');
    expect(classifiedP2021?.statusCode).toBe(503);
    expect(classifiedP2021?.reason).toContain('prisma migrate deploy');
    expect(classifiedP2021?.clientMessage).not.toContain('secret');
    expect(classifiedP2021?.clientMessage).not.toContain('postgresql://');

    const unreachableErr = new Prisma.PrismaClientInitializationError(
      'Can\'t reach database server at secret-host.internal:5432',
      '6.5.0',
      'P1001',
    );
    const classifiedP1001 = classifyDatabaseError(
      unreachableErr,
      'postgresql://user:pass@remote.db.internal:5432/flavion',
    );
    expect(classifiedP1001?.code).toBe('P1001');
    expect(classifiedP1001?.statusCode).toBe(503);
    expect(classifiedP1001?.clientMessage).not.toContain('secret-host');

    // Prisma v6 often omits errorCode on unreachable / malformed URL init errors
    const noCodeUnreachable = new Prisma.PrismaClientInitializationError(
      "Can't reach database server at `secret-host.internal:5432`",
      '6.5.0',
    );
    const inferred = classifyDatabaseError(
      noCodeUnreachable,
      'postgresql://user:pass@remote.db.internal:5432/flavion',
    );
    expect(inferred?.code).toBe('P1001');
    expect(inferred?.reason).not.toContain('secret-host');

    const quotedUrlErr = new Prisma.PrismaClientInitializationError('Validation Error Count: 1', '6.5.0');
    const quotedResult = classifyDatabaseError(
      quotedUrlErr,
      '"postgresql://user:pass@remote.db.internal:5432/flavion"',
    );
    expect(quotedResult?.code).toBe('INVALID_DATABASE_URL');
    expect(quotedResult?.reason).toContain('quotes');
    expect(quotedResult?.reason).not.toContain('pass');

    const prefixResult = classifyDatabaseError(
      quotedUrlErr,
      'DATABASE_URL=postgresql://user:pass@remote.db.internal:5432/flavion',
    );
    expect(prefixResult?.code).toBe('INVALID_DATABASE_URL');
    expect(prefixResult?.reason).toContain('DATABASE_URL=');
    expect(prefixResult?.reason).not.toContain('pass');

    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const localhostResult = classifyDatabaseError(
        noCodeUnreachable,
        'postgresql://user:pass@localhost:5432/twiggy_genie?schema=public',
      );
      expect(localhostResult?.code).toBe('LOCALHOST_DATABASE_URL');
      expect(localhostResult?.reason).toContain('localhost');
      expect(localhostResult?.reason).not.toContain('pass');
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });

  it('returns 401 UNAUTHORIZED (never 500 or 404) for login with invalid credentials', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: `missing+${randomUUID()}@example.com`,
        password: 'wrong-password-123',
      },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHORIZED');
  });

  it('verifies valid login, profile retrieval, session persistence, and logout revocation', async () => {
    const email = `diag+${randomUUID()}@twiggy.local`;
    const password = `DiagPass!${randomUUID().slice(0, 8)}`;
    createdEmails.push(email);

    // 1. Register isolated diagnostic user
    const regRes = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Diagnostic User',
        email,
        password,
        city: 'Bengaluru',
        diet: 'veg',
        allergens: ['peanut'],
      },
    });
    expect(regRes.statusCode).toBe(201);
    const regCookie = extractCookieHeader(regRes.headers['set-cookie']);
    expect(regCookie).toContain('twiggy_session=');

    // 2. Login with valid credentials
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password },
    });
    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.json().user.email).toBe(email);
    const sessionCookie = extractCookieHeader(loginRes.headers['set-cookie']);
    expect(sessionCookie).toContain('twiggy_session=');

    // 3. Retrieve profile using persisted session cookie across multiple requests
    const me1 = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: sessionCookie },
    });
    expect(me1.statusCode).toBe(200);
    expect(me1.json().user.email).toBe(email);

    const me2 = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: sessionCookie },
    });
    expect(me2.statusCode).toBe(200);
    expect(me2.json().user.id).toBe(me1.json().user.id);

    // 4. Logout revokes session immediately
    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie: sessionCookie },
    });
    expect(logoutRes.statusCode).toBe(200);

    const afterLogout = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: sessionCookie },
    });
    expect(afterLogout.statusCode).toBe(401);
  });

  it('checks whether seeded demo account exists in the active database', async () => {
    const demo = await prisma.user.findUnique({
      where: { email: 'demo@twiggy.local' },
      select: { id: true, email: true, role: true },
    });
    expect(demo?.email).toBe('demo@twiggy.local');
    expect(demo?.role).toBe('USER');
  });
});
