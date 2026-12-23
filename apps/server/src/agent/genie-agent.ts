import type { Prisma } from '@prisma/client';
import { streamText, stepCountIs, type LanguageModel, type ModelMessage } from 'ai';
import {
  ERROR_CODES,
  type ConversationDto,
  type ConversationMemory,
  type ConversationMessageDto,
  type ToolTraceEvent,
} from '@twiggy/shared';
import { prisma } from '../db/client.js';
import { AppError } from '../errors/app-error.js';
import { getUserProfile } from '../services/profile.service.js';
import { connectGenieMcpBridge } from './mcp-client.js';
import { extractLatestMemory } from './memory.js';
import { createLanguageModelFromEnv } from './model-factory.js';
import { buildGenieSystemPrompt } from './prompt.js';

export type GenieStreamEvent =
  | { type: 'status'; message: string }
  | { type: 'tool_start'; toolName: string; args: Record<string, unknown> }
  | { type: 'tool_result'; trace: ToolTraceEvent }
  | { type: 'text_delta'; delta: string }
  | {
      type: 'done';
      message: ConversationMessageDto;
      memory: ConversationMemory;
      toolCalls: ToolTraceEvent[];
    }
  | { type: 'error'; code: string; message: string };

export async function listConversations(userId: string): Promise<ConversationDto[]> {
  const rows = await prisma.conversation.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    take: 50,
  });
  return rows.map((c) => ({
    id: c.id,
    title: c.title,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  }));
}

export async function createConversation(
  userId: string,
  title?: string,
): Promise<ConversationDto> {
  const created = await prisma.conversation.create({
    data: {
      userId,
      title: title?.trim() || 'New Genie Chat',
    },
  });
  return {
    id: created.id,
    title: created.title,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
    messages: [],
  };
}

export async function getConversation(
  userId: string,
  conversationId: string,
): Promise<ConversationDto> {
  const conv = await prisma.conversation.findFirst({
    where: { id: conversationId, userId },
    include: { messages: { orderBy: { createdAt: 'asc' } } },
  });
  if (!conv) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Conversation not found.');
  }

  const memory = extractLatestMemory(conv.messages);

  return {
    id: conv.id,
    title: conv.title,
    createdAt: conv.createdAt.toISOString(),
    updatedAt: conv.updatedAt.toISOString(),
    memory,
    messages: conv.messages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      metadata: (m.metadata as ConversationMessageDto['metadata']) ?? null,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

export async function deleteConversation(userId: string, conversationId: string): Promise<void> {
  const deleted = await prisma.conversation.deleteMany({
    where: { id: conversationId, userId },
  });
  if (deleted.count === 0) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Conversation not found.');
  }
}

export interface RunGenieTurnOptions {
  userId: string;
  conversationId: string;
  userContent: string;
  bearerToken: string;
  mcpUrl?: string;
  modelOverride?: LanguageModel;
  onEvent?: (event: GenieStreamEvent) => void;
}

export interface TokenUsageSummary {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface RunGenieTurnResult {
  userMessage: ConversationMessageDto;
  assistantMessage: ConversationMessageDto;
  memory: ConversationMemory;
  toolCalls: ToolTraceEvent[];
  usage: TokenUsageSummary | null;
}

export async function runGenieTurn(options: RunGenieTurnOptions): Promise<RunGenieTurnResult> {
  const conv = await prisma.conversation.findFirst({
    where: { id: options.conversationId, userId: options.userId },
    include: { messages: { orderBy: { createdAt: 'asc' } } },
  });
  if (!conv) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Conversation not found.');
  }

  // Validate LLM provider BEFORE opening MCP session or claiming success
  const model = options.modelOverride ?? createLanguageModelFromEnv();

  const profile = await getUserProfile(options.userId);
  const initialMemory = extractLatestMemory(conv.messages);

  // Persist user message immediately
  const savedUserMsg = await prisma.conversationMessage.create({
    data: {
      conversationId: conv.id,
      role: 'user',
      content: options.userContent,
    },
  });

  // Update conversation title on first message
  if (conv.messages.length === 0 && conv.title === 'New Genie Chat') {
    const snippet = options.userContent.trim().slice(0, 60);
    await prisma.conversation.update({
      where: { id: conv.id },
      data: { title: snippet.length > 0 ? snippet : 'Genie Chat' },
    });
  }

  // Convert DB history into Vercel AI SDK ModelMessages (bounded window of last 20 turns)
  const historyMessages: ModelMessage[] = conv.messages
    .slice(-20)
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));
  historyMessages.push({ role: 'user', content: options.userContent });

  const systemPrompt = buildGenieSystemPrompt({ profile, memory: initialMemory });

  options.onEvent?.({ type: 'status', message: 'Connecting to Twiggy MCP server…' });

  const bridge = await connectGenieMcpBridge({
    mcpUrl: options.mcpUrl,
    bearerToken: options.bearerToken,
    userMessage: options.userContent,
    initialMemory,
    onToolStart: (ev) => {
      options.onEvent?.({ type: 'tool_start', toolName: ev.toolName, args: ev.args });
    },
    onToolResult: (trace) => {
      options.onEvent?.({ type: 'tool_result', trace });
    },
  });

  let assistantText = '';
  let usage: TokenUsageSummary | null = null;
  try {
    const result = streamText({
      model,
      system: systemPrompt,
      messages: historyMessages,
      tools: bridge.tools,
      stopWhen: stepCountIs(8),
    });

    for await (const part of result.fullStream) {
      if (part.type === 'text-delta') {
        const delta = part.text;
        assistantText += delta;
        options.onEvent?.({ type: 'text_delta', delta });
      } else if (part.type === 'error') {
        throw part.error instanceof Error ? part.error : new Error('LLM stream error.');
      }
    }

    try {
      const totalUsage = await result.totalUsage;
      if (totalUsage) {
        const inputTokens = typeof totalUsage.inputTokens === 'number' ? totalUsage.inputTokens : 0;
        const outputTokens =
          typeof totalUsage.outputTokens === 'number' ? totalUsage.outputTokens : 0;
        usage = {
          inputTokens,
          outputTokens,
          totalTokens: inputTokens + outputTokens,
        };
      }
    } catch {
      usage = null;
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'LLM provider failed unexpectedly.';
    const friendlyMsg = `Genie AI could not complete your request because the language model provider encountered an error (${message}). Your cart and orders were not silently modified — you can continue browsing and ordering manually.`;

    const failedAssistantMsg = await prisma.conversationMessage.create({
      data: {
        conversationId: conv.id,
        role: 'assistant',
        content: friendlyMsg,
        metadata: {
          toolCalls: bridge.traces,
          memory: bridge.getMemory(),
          error: { code: ERROR_CODES.LLM_UNAVAILABLE, message },
        } as unknown as Prisma.InputJsonValue,
      },
    });

    options.onEvent?.({
      type: 'error',
      code: ERROR_CODES.LLM_UNAVAILABLE,
      message: friendlyMsg,
    });

    await bridge.close();

    throw new AppError(ERROR_CODES.LLM_UNAVAILABLE, 503, friendlyMsg, {
      messageId: failedAssistantMsg.id,
    });
  } finally {
    await bridge.close();
  }

  const finalMemory = bridge.getMemory();
  const finalContent =
    assistantText.trim() ||
    'I checked your request, but no text response was generated. Please try rephrasing or inspect your cart directly.';

  const savedAssistantMsg = await prisma.conversationMessage.create({
    data: {
      conversationId: conv.id,
      role: 'assistant',
      content: finalContent,
      metadata: {
        toolCalls: bridge.traces,
        memory: finalMemory,
      } as unknown as Prisma.InputJsonValue,
    },
  });

  await prisma.conversation.update({
    where: { id: conv.id },
    data: { updatedAt: new Date() },
  });

  const userMessageDto: ConversationMessageDto = {
    id: savedUserMsg.id,
    role: 'user',
    content: savedUserMsg.content,
    metadata: null,
    createdAt: savedUserMsg.createdAt.toISOString(),
  };

  const assistantMessageDto: ConversationMessageDto = {
    id: savedAssistantMsg.id,
    role: 'assistant',
    content: savedAssistantMsg.content,
    metadata: {
      toolCalls: bridge.traces,
      memory: finalMemory,
    },
    createdAt: savedAssistantMsg.createdAt.toISOString(),
  };

  options.onEvent?.({
    type: 'done',
    message: assistantMessageDto,
    memory: finalMemory,
    toolCalls: bridge.traces,
  });

  return {
    userMessage: userMessageDto,
    assistantMessage: assistantMessageDto,
    memory: finalMemory,
    toolCalls: bridge.traces,
    usage,
  };
}
