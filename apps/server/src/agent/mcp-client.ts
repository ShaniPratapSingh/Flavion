import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { jsonSchema, tool, type ToolSet } from 'ai';
import { ERROR_CODES, type ConversationMemory, type ToolTraceEvent } from '@twiggy/shared';
import { getEnv } from '../config/env.js';
import { sanitizeToolInput } from '../services/tool-log.service.js';
import {
  isExplicitHighValueApproval,
  isExplicitOrderConfirmation,
  updateMemoryFromToolResult,
} from './memory.js';

export interface GenieMcpBridgeOptions {
  mcpUrl?: string;
  bearerToken: string;
  userMessage: string;
  initialMemory: ConversationMemory;
  onToolStart?: (event: { toolName: string; args: Record<string, unknown> }) => void;
  onToolResult?: (event: ToolTraceEvent) => void;
}

export interface GenieMcpBridge {
  tools: ToolSet;
  traces: ToolTraceEvent[];
  getMemory: () => ConversationMemory;
  close: () => Promise<void>;
}

function resolveDefaultMcpUrl(): string {
  const env = getEnv();
  if (env.MCP_SERVER_URL) {
    return env.MCP_SERVER_URL;
  }
  const host = env.HOST === '0.0.0.0' ? '127.0.0.1' : env.HOST;
  return `http://${host}:${env.PORT}/mcp`;
}

function summarizeToolResult(
  toolName: string,
  status: ToolTraceEvent['status'],
  payload: Record<string, unknown> | undefined,
): string {
  if (status !== 'SUCCESS') {
    const err = payload?.error as { code?: string; message?: string } | undefined;
    return err?.message ?? `${toolName} failed (${err?.code ?? status}).`;
  }

  switch (toolName) {
    case 'search_restaurants': {
      const total = typeof payload?.total === 'number' ? payload.total : 0;
      const list = (payload?.restaurants as Array<unknown> | undefined) ?? [];
      return `Found ${total} matching restaurants (showing ${list.length}).`;
    }
    case 'get_menu': {
      const rest = payload?.restaurant as { name?: string; id?: string } | undefined;
      const count = typeof payload?.dish_count === 'number' ? payload.dish_count : 0;
      return `Loaded ${count} menu items from ${rest?.name ?? rest?.id ?? 'restaurant'}.`;
    }
    case 'add_to_cart': {
      const cart = payload?.cart as { itemCount?: number; subtotal?: number } | undefined;
      return `Cart updated: ${cart?.itemCount ?? 0} item(s), subtotal ₹${cart?.subtotal ?? 0}.`;
    }
    case 'view_cart': {
      const cart = payload?.cart as { itemCount?: number; total?: number } | undefined;
      return `Viewed cart: ${cart?.itemCount ?? 0} item(s), total ₹${cart?.total ?? 0}.`;
    }
    case 'preview_order': {
      const total = typeof payload?.total === 'number' ? payload.total : 0;
      if (payload?.requires_high_value_approval === true && !payload?.confirmation_id) {
        return `Preview calculated (₹${total}) — requires explicit high-value approval before issuing confirmation ID.`;
      }
      return `Order preview ready: total ₹${total} (confirmation issued).`;
    }
    case 'place_order': {
      const order = payload?.order as { orderNumber?: string; status?: string } | undefined;
      return `Order ${order?.orderNumber ?? ''} placed (${order?.status ?? 'PLACED'}).`;
    }
    case 'track_order': {
      const order = payload?.order as { orderNumber?: string; status?: string } | undefined;
      return `Order ${order?.orderNumber ?? ''} status: ${order?.status ?? 'unknown'}.`;
    }
    case 'cancel_order': {
      const order = payload?.order as { orderNumber?: string; status?: string } | undefined;
      return `Order ${order?.orderNumber ?? ''} cancelled (${order?.status ?? 'CANCELLED'}).`;
    }
    default:
      return `${toolName} completed.`;
  }
}

function redactConfirmationInResult(
  payload: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!payload) return undefined;
  if (typeof payload.confirmation_id === 'string') {
    return {
      ...payload,
      confirmation_id: `${payload.confirmation_id.slice(0, 8)}…[REDACTED]`,
    };
  }
  return payload;
}

/**
 * Connects Genie to the EXACT SAME authenticated Streamable HTTP /mcp server
 * used by external MCP clients. Zero direct commerce-service bypasses.
 */
export async function connectGenieMcpBridge(
  options: GenieMcpBridgeOptions,
): Promise<GenieMcpBridge> {
  const mcpUrl = options.mcpUrl ?? resolveDefaultMcpUrl();
  const client = new Client({
    name: 'twiggy-genie-web-agent',
    version: '0.1.0',
  });

  const transport = new StreamableHTTPClientTransport(new URL(mcpUrl), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${options.bearerToken}`,
      },
    },
  });

  await client.connect(transport);

  const discovered = await client.listTools();
  const traces: ToolTraceEvent[] = [];
  let memory: ConversationMemory = { ...options.initialMemory };

  const tools: ToolSet = {};

  for (const mcpTool of discovered.tools) {
    const schemaObj = (mcpTool.inputSchema ?? {
      type: 'object',
      properties: {},
    }) as Record<string, unknown>;

    tools[mcpTool.name] = tool({
      description: mcpTool.description ?? `Twiggy MCP tool: ${mcpTool.name}`,
      inputSchema: jsonSchema<Record<string, unknown>>(schemaObj),
      execute: async (args) => {
        const start = Date.now();
        const sanitizedArgs = sanitizeToolInput(args) as Record<string, unknown>;
        options.onToolStart?.({ toolName: mcpTool.name, args: sanitizedArgs });

        // Agent-layer confirmation guard: even if LLM hallucinates a place_order call,
        // block it unless a valid pending preview exists AND this turn explicitly confirms it.
        if (mcpTool.name === 'place_order') {
          const pending = memory.pendingPreview;
          const isUnexpired =
            pending?.expiresAt && new Date(pending.expiresAt).getTime() > Date.now();

          if (!pending || !pending.confirmationId || !isUnexpired) {
            const blockedPayload = {
              error: {
                code: ERROR_CODES.CONFIRMATION_REQUIRED,
                message:
                  'Cannot place order: no valid, unexpired order preview confirmation exists in this conversation. Call preview_order, present the charges, and wait for explicit user confirmation.',
              },
            };
            const trace: ToolTraceEvent = {
              toolName: mcpTool.name,
              args: sanitizedArgs,
              status: 'DENIED',
              errorCode: ERROR_CODES.CONFIRMATION_REQUIRED,
              summary: blockedPayload.error.message,
              durationMs: Date.now() - start,
              result: blockedPayload,
            };
            traces.push(trace);
            options.onToolResult?.(trace);
            return blockedPayload;
          }

          if (!isExplicitOrderConfirmation(options.userMessage, true)) {
            const blockedPayload = {
              error: {
                code: ERROR_CODES.CONFIRMATION_REQUIRED,
                message:
                  'Cannot place order yet: the user has not explicitly confirmed this specific pending order preview.',
              },
            };
            const trace: ToolTraceEvent = {
              toolName: mcpTool.name,
              args: sanitizedArgs,
              status: 'DENIED',
              errorCode: ERROR_CODES.CONFIRMATION_REQUIRED,
              summary: blockedPayload.error.message,
              durationMs: Date.now() - start,
              result: blockedPayload,
            };
            traces.push(trace);
            options.onToolResult?.(trace);
            return blockedPayload;
          }
        }

        // Agent-layer high-value acknowledgement guard
        if (
          mcpTool.name === 'preview_order' &&
          args.high_value_acknowledged === true &&
          !isExplicitHighValueApproval(options.userMessage)
        ) {
          const blockedPayload = {
            error: {
              code: ERROR_CODES.HIGH_VALUE_APPROVAL_REQUIRED,
              message:
                'Cannot set high_value_acknowledged: true without explicit high-value approval from the user in this message.',
            },
          };
          const trace: ToolTraceEvent = {
            toolName: mcpTool.name,
            args: sanitizedArgs,
            status: 'DENIED',
            errorCode: ERROR_CODES.HIGH_VALUE_APPROVAL_REQUIRED,
            summary: blockedPayload.error.message,
            durationMs: Date.now() - start,
            result: blockedPayload,
          };
          traces.push(trace);
          options.onToolResult?.(trace);
          return blockedPayload;
        }

        // Execute REAL MCP call over Streamable HTTP /mcp
        try {
          const response = await client.callTool({
            name: mcpTool.name,
            arguments: args,
          });

          const textPart = (response.content as Array<{ type: string; text?: string }>).find(
            (c) => c.type === 'text',
          );
          let payload: Record<string, unknown> | undefined;
          if (textPart?.text) {
            try {
              payload = JSON.parse(textPart.text) as Record<string, unknown>;
            } catch {
              payload = { raw: textPart.text };
            }
          }

          const isError = response.isError === true;
          const errorObj = payload?.error as { code?: string } | undefined;
          const status: ToolTraceEvent['status'] = isError
            ? errorObj?.code === ERROR_CODES.INTERNAL_ERROR
              ? 'ERROR'
              : 'DENIED'
            : 'SUCCESS';

          memory = updateMemoryFromToolResult(memory, mcpTool.name, status, payload);

          const trace: ToolTraceEvent = {
            toolName: mcpTool.name,
            args: sanitizedArgs,
            status,
            ...(errorObj?.code ? { errorCode: errorObj.code } : {}),
            summary: summarizeToolResult(mcpTool.name, status, payload),
            durationMs: Date.now() - start,
            result: redactConfirmationInResult(payload),
          };
          traces.push(trace);
          options.onToolResult?.(trace);

          return payload ?? {};
        } catch (err) {
          const message = err instanceof Error ? err.message : 'MCP call failed.';
          const errPayload = {
            error: {
              code: ERROR_CODES.INTERNAL_ERROR,
              message,
            },
          };
          const trace: ToolTraceEvent = {
            toolName: mcpTool.name,
            args: sanitizedArgs,
            status: 'ERROR',
            errorCode: ERROR_CODES.INTERNAL_ERROR,
            summary: message,
            durationMs: Date.now() - start,
            result: errPayload,
          };
          traces.push(trace);
          options.onToolResult?.(trace);
          return errPayload;
        }
      },
    });
  }

  return {
    tools,
    traces,
    getMemory: () => ({ ...memory }),
    close: async () => {
      await client.close();
    },
  };
}
