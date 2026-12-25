import { createHash } from 'node:crypto';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import {
  ERROR_CODES,
  healthResponseSchema,
  type ApiErrorEnvelope,
  type HealthResponse,
} from '@twiggy/shared';
import { getEnv } from './config/env.js';
import { prisma } from './db/client.js';
import { AppError } from './errors/app-error.js';
import { classifyDatabaseError } from './errors/prisma-error.js';
import { authRoutes } from './routes/auth.routes.js';
import { cartRoutes } from './routes/cart.routes.js';
import { catalogRoutes } from './routes/catalog.routes.js';
import { conversationRoutes } from './routes/conversation.routes.js';
import { orderRoutes } from './routes/order.routes.js';
import { profileRoutes } from './routes/profile.routes.js';
import { mcpRoutes } from './mcp/route.js';

export async function buildApp(): Promise<FastifyInstance> {
  const env = getEnv();

  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          '*.password',
          '*.token',
          '*.sessionToken',
        ],
        censor: '[REDACTED]',
      },
      transport:
        env.NODE_ENV === 'development'
          ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:standard' } }
          : undefined,
    },
    bodyLimit: 1024 * 1024, // 1 MB
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
  });

  const allowedOrigins = env.FRONTEND_ORIGIN.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  await app.register(cors, {
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Accept',
      'Mcp-Session-Id',
      'MCP-Protocol-Version',
      'x-eval-key',
    ],
    exposedHeaders: ['Mcp-Session-Id'],
  });

  await app.register(cookie);

  await app.register(rateLimit, {
    max: env.NODE_ENV === 'production' ? 300 : 1200,
    timeWindow: '1 minute',
    allowList: env.NODE_ENV === 'test' ? ['127.0.0.1', '::1'] : [],
    keyGenerator: (req) => {
      const auth = req.headers.authorization;
      if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
        const hash = createHash('sha256').update(auth.slice(7).trim()).digest('hex').slice(0, 16);
        return `tok:${hash}`;
      }
      return req.ip;
    },
  });

  app.setErrorHandler((err: unknown, request, reply) => {
    if (err instanceof AppError) {
      const envelope: ApiErrorEnvelope = {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
          requestId: request.id,
        },
      };
      return reply.status(err.statusCode).send(envelope);
    }

    if (err instanceof ZodError) {
      const envelope: ApiErrorEnvelope = {
        error: {
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Request validation failed.',
          details: { issues: err.issues },
          requestId: request.id,
        },
      };
      return reply.status(400).send(envelope);
    }

    const dbErr = classifyDatabaseError(err);
    if (dbErr) {
      request.log.error(
        {
          prismaCode: dbErr.code,
          prismaReason: dbErr.reason,
          errName: err instanceof Error ? err.name : typeof err,
          requestId: request.id,
        },
        'Database unavailability or schema error',
      );
      const envelope: ApiErrorEnvelope = {
        error: {
          code: ERROR_CODES.SERVICE_UNAVAILABLE,
          message: dbErr.clientMessage,
          requestId: request.id,
        },
      };
      return reply.status(dbErr.statusCode).send(envelope);
    }

    request.log.error({ err }, 'Unhandled request error');
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    const statusCode =
      typeof err === 'object' &&
      err !== null &&
      'statusCode' in err &&
      typeof err.statusCode === 'number'
        ? err.statusCode
        : 500;

    const envelope: ApiErrorEnvelope = {
      error: {
        code: statusCode === 429 ? ERROR_CODES.RATE_LIMITED : ERROR_CODES.INTERNAL_ERROR,
        message: env.NODE_ENV === 'production' && statusCode >= 500 ? 'Internal server error' : message,
        requestId: request.id,
      },
    };
    return reply.status(statusCode).send(envelope);
  });

  const healthHandler = async (_request: unknown, reply: { status: (code: number) => { send: (body: HealthResponse) => unknown } }) => {
    try {
      const [restaurants, dishes, openRestaurants, closedRestaurants] = await Promise.all([
        prisma.restaurant.count(),
        prisma.dish.count(),
        prisma.restaurant.count({ where: { isOpen: true } }),
        prisma.restaurant.count({ where: { isOpen: false } }),
      ]);

      const payload: HealthResponse = healthResponseSchema.parse({
        status: 'ok',
        service: 'twiggy-genie-server',
        version: '0.1.0',
        timestamp: new Date().toISOString(),
        database: {
          connected: true,
          restaurants,
          dishes,
          openRestaurants,
          closedRestaurants,
        },
      });

      return reply.status(200).send(payload);
    } catch (err) {
      const dbErr = classifyDatabaseError(err);
      app.log.error(
        {
          err,
          ...(dbErr ? { prismaCode: dbErr.code, prismaReason: dbErr.reason } : {}),
        },
        'Health check database failure',
      );
      const payload: HealthResponse = healthResponseSchema.parse({
        status: 'degraded',
        service: 'twiggy-genie-server',
        version: '0.1.0',
        timestamp: new Date().toISOString(),
        database: {
          connected: false,
          restaurants: 0,
          dishes: 0,
          openRestaurants: 0,
          closedRestaurants: 0,
          ...(dbErr ? { errorCode: dbErr.code, reason: dbErr.reason } : {}),
        },
      });
      return reply.status(503).send(payload);
    }
  };

  app.get('/api/health', healthHandler);
  app.get('/health', healthHandler);

  await app.register(authRoutes);
  await app.register(profileRoutes);
  await app.register(catalogRoutes);
  await app.register(cartRoutes);
  await app.register(orderRoutes);
  await app.register(conversationRoutes);
  await app.register(mcpRoutes);

  return app;
}
