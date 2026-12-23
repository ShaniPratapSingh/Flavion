import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { ERROR_CODES } from '@twiggy/shared';
import { authenticateRawToken } from '../auth/auth-service.js';
import { createTwiggyMcpServer } from './tools.js';

function sendJsonRpcAuthError(reply: FastifyReply, message: string) {
  return reply
    .status(401)
    .header('WWW-Authenticate', 'Bearer realm="twiggy-genie-mcp"')
    .send({
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message,
        data: { errorCode: ERROR_CODES.UNAUTHORIZED },
      },
      id: null,
    });
}

async function authenticateMcpBearer(request: FastifyRequest, reply: FastifyReply) {
  const authHeader = request.headers.authorization;
  if (typeof authHeader !== 'string') {
    await sendJsonRpcAuthError(
      reply,
      'Unauthorized: missing Authorization: Bearer <token> header.',
    );
    return null;
  }

  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const rawToken = match?.[1]?.trim();
  if (!rawToken) {
    await sendJsonRpcAuthError(reply, 'Unauthorized: malformed Authorization Bearer header.');
    return null;
  }

  const auth = await authenticateRawToken(rawToken);
  if (!auth) {
    await sendJsonRpcAuthError(reply, 'Unauthorized: invalid, expired, or revoked Bearer token.');
    return null;
  }

  return auth;
}

/**
 * Registers the official MCP Streamable HTTP endpoint at exact path: /mcp
 * Uses stateless mode (per-request McpServer & transport) bound strictly to the
 * authenticated Bearer token user — zero cross-user state leakage.
 */
export async function mcpRoutes(app: FastifyInstance): Promise<void> {
  app.post('/mcp', async (request, reply) => {
    const auth = await authenticateMcpBearer(request, reply);
    if (!auth) return;

    const server = createTwiggyMcpServer(auth);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    reply.raw.on('close', () => {
      void transport.close();
      void server.close();
    });

    await server.connect(transport);
    reply.hijack();
    await transport.handleRequest(request.raw, reply.raw, request.body);
  });

  app.get('/mcp', async (request, reply) => {
    const auth = await authenticateMcpBearer(request, reply);
    if (!auth) return;

    return reply.status(405).send({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed: /mcp operates in stateless Streamable HTTP POST mode.',
      },
      id: null,
    });
  });

  app.delete('/mcp', async (request, reply) => {
    const auth = await authenticateMcpBearer(request, reply);
    if (!auth) return;

    return reply.status(405).send({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed: no persistent sessions to terminate in stateless mode.',
      },
      id: null,
    });
  });
}
