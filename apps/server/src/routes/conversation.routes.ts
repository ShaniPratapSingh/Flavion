import type { FastifyInstance } from 'fastify';
import { createConversationSchema, sendMessageSchema, uuidSchema } from '@twiggy/shared';
import { requireAuth } from '../auth/middleware.js';
import {
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  runGenieTurn,
} from '../agent/genie-agent.js';
import { prisma } from '../db/client.js';

export async function conversationRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/conversations', { preHandler: requireAuth }, async (request, reply) => {
    const conversations = await listConversations(request.auth!.userId);
    return reply.status(200).send({ conversations });
  });

  app.post('/api/conversations', { preHandler: requireAuth }, async (request, reply) => {
    const input = createConversationSchema.parse(request.body ?? {});
    const conversation = await createConversation(request.auth!.userId, input.title);
    return reply.status(201).send({ conversation });
  });

  app.get('/api/conversations/:id', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const conversationId = uuidSchema.parse(id);
    const conversation = await getConversation(request.auth!.userId, conversationId);
    return reply.status(200).send({ conversation });
  });

  app.delete('/api/conversations/:id', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const conversationId = uuidSchema.parse(id);
    await deleteConversation(request.auth!.userId, conversationId);
    return reply.status(200).send({ ok: true });
  });

  app.post(
    '/api/conversations/:id/messages',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const conversationId = uuidSchema.parse(id);
      const input = sendMessageSchema.parse(request.body);

      const query = request.query as { stream?: string };
      const wantsStream =
        input.stream === true ||
        query.stream === 'true' ||
        (request.headers.accept ?? '').includes('text/event-stream');

      const protocol = 'http';
      const host = request.headers.host;
      const mcpUrl = host ? `${protocol}://${host}/mcp` : undefined;

      if (!wantsStream) {
        const turn = await runGenieTurn({
          userId: request.auth!.userId,
          conversationId,
          userContent: input.content,
          bearerToken: request.rawToken!,
          mcpUrl,
        });
        return reply.status(200).send(turn);
      }

      reply.hijack();
      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });

      const writeEvent = (event: { type: string; [key: string]: unknown }) => {
        if (!reply.raw.writableEnded) {
          reply.raw.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
        }
      };

      try {
        await runGenieTurn({
          userId: request.auth!.userId,
          conversationId,
          userContent: input.content,
          bearerToken: request.rawToken!,
          mcpUrl,
          onEvent: (ev) => writeEvent(ev as { type: string; [key: string]: unknown }),
        });
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code: unknown }).code)
            : 'INTERNAL_ERROR';
        const message = err instanceof Error ? err.message : 'Unexpected agent error.';
        writeEvent({ type: 'error', code, message });
      } finally {
        if (!reply.raw.writableEnded) {
          reply.raw.end();
        }
      }
    },
  );

  // User-scoped MCP/REST tool execution audit log (for live transparency UI)
  app.get('/api/audit/tools', { preHandler: requireAuth }, async (request, reply) => {
    const q = request.query as { limit?: string };
    const limit = Math.min(100, Math.max(1, Number(q.limit ?? 30) || 30));
    const logs = await prisma.toolExecutionLog.findMany({
      where: { userId: request.auth!.userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return reply.status(200).send({
      logs: logs.map((l) => ({
        id: l.id,
        channel: l.channel,
        toolName: l.toolName,
        input: l.inputSanitized,
        status: l.status,
        errorCode: l.errorCode,
        durationMs: l.durationMs,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  });
}
