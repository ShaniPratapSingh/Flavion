import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { buildApp } from '../src/app.js';
import { resetEnvCacheForTest } from '../src/config/env.js';
import { createConversation, runGenieTurn, type GenieStreamEvent } from '../src/agent/genie-agent.js';
import { connectGenieMcpBridge } from '../src/agent/mcp-client.js';
import {
  emptyConversationMemory,
  isExplicitHighValueApproval,
  isExplicitOrderConfirmation,
} from '../src/agent/memory.js';

const prisma = new PrismaClient();
let app: FastifyInstance;
let apiBaseUrl: string;
let mcpUrl: string;
const createdUserIds: string[] = [];

async function getEvalToken(profile: {
  diet: 'jain' | 'veg' | 'eggetarian' | 'nonveg';
  allergens: string[];
  city: 'Bengaluru' | 'Mumbai' | 'Delhi' | 'Hyderabad' | 'Pune' | 'Chennai';
  budget?: number;
}): Promise<{ token: string; userId: string }> {
  const res = await fetch(`${apiBaseUrl}/api/eval/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(profile),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { token: string };
  const meRes = await fetch(`${apiBaseUrl}/api/auth/me`, {
    headers: { authorization: `Bearer ${body.token}` },
  });
  const me = (await meRes.json()) as { user: { userId: string } };
  createdUserIds.push(me.user.userId);
  return { token: body.token, userId: me.user.userId };
}

function makeTextStreamModel(text: string) {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: 'text-start', id: 't1' },
          { type: 'text-delta', id: 't1', delta: text },
          { type: 'text-end', id: 't1' },
          {
            type: 'finish',
            finishReason: { unified: 'stop', raw: 'stop' },
            usage: {
              inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 10, text: 10, reasoning: 0 },
            },
          },
        ],
      }),
    }),
  });
}

function makeToolThenTextModel(toolName: string, inputObj: Record<string, unknown>, finalText: string) {
  let step = 0;
  return new MockLanguageModelV4({
    doStream: async () => {
      step += 1;
      if (step === 1) {
        return {
          stream: simulateReadableStream({
            chunks: [
              {
                type: 'tool-call',
                toolCallId: `call_${step}_${toolName}`,
                toolName,
                input: JSON.stringify(inputObj),
              },
              {
                type: 'finish',
                finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
                usage: {
                  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
                  outputTokens: { total: 10, text: 0, reasoning: 0 },
                },
              },
            ],
          }),
        };
      }
      return {
        stream: simulateReadableStream({
          chunks: [
            { type: 'text-start', id: 't2' },
            { type: 'text-delta', id: 't2', delta: finalText },
            { type: 'text-end', id: 't2' },
            {
              type: 'finish',
              finishReason: { unified: 'stop', raw: 'stop' },
              usage: {
                inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
                outputTokens: { total: 10, text: 10, reasoning: 0 },
              },
            },
          ],
        }),
      };
    },
  });
}

beforeAll(async () => {
  app = await buildApp();
  await app.listen({ port: 0, host: '127.0.0.1' });
  const address = app.server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind ephemeral port');
  }
  apiBaseUrl = `http://127.0.0.1:${address.port}`;
  mcpUrl = `${apiBaseUrl}/mcp`;
});

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await app.close();
  await prisma.$disconnect();
});

describe('Phase 5 — Genie AI Agent, MCP Client Bridge & Conversation Safety', () => {
  it('enforces explicit confirmation and high-value approval rules deterministically', () => {
    // Unrelated "yes" with NO pending preview must never confirm an order
    expect(isExplicitOrderConfirmation('yes', false)).toBe(false);
    expect(isExplicitOrderConfirmation('please place the order', false)).toBe(false);

    // Negation or modification intent must never confirm an order
    expect(isExplicitOrderConfirmation('no, wait', true)).toBe(false);
    expect(isExplicitOrderConfirmation('yes, but change the paneer dish', true)).toBe(false);
    expect(isExplicitOrderConfirmation('sounds nice, show desserts', true)).toBe(false);

    // Clear confirmation with pending preview succeeds
    expect(isExplicitOrderConfirmation('yes', true)).toBe(true);
    expect(isExplicitOrderConfirmation('Please confirm and place my order', true)).toBe(true);

    // High-value approval requires explicit approval language
    expect(isExplicitHighValueApproval('ok')).toBe(false);
    expect(isExplicitHighValueApproval('no, too expensive')).toBe(false);
    expect(isExplicitHighValueApproval('I approve the total above ₹2,000')).toBe(true);
  });

  it('returns honest 503 LLM_UNAVAILABLE fallback and preserves conversation isolation', async () => {
    const userA = await getEvalToken({ diet: 'veg', allergens: ['peanut'], city: 'Bengaluru' });
    const userB = await getEvalToken({ diet: 'nonveg', allergens: [], city: 'Mumbai' });

    // Create conversation for User A
    const createRes = await fetch(`${apiBaseUrl}/api/conversations`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${userA.token}`,
      },
      body: JSON.stringify({ title: 'Dinner search' }),
    });
    expect(createRes.status).toBe(201);
    const { conversation } = (await createRes.json()) as { conversation: { id: string } };

    // User B cannot access or delete User A's conversation
    const stealGet = await fetch(`${apiBaseUrl}/api/conversations/${conversation.id}`, {
      headers: { authorization: `Bearer ${userB.token}` },
    });
    expect(stealGet.status).toBe(404);

    // Temporarily clear AI API keys so test is hermetic whether or not developer has live key in .env
    const prevAiKey = process.env.AI_API_KEY;
    const prevLlmKey = process.env.LLM_API_KEY;
    process.env.AI_API_KEY = '';
    process.env.LLM_API_KEY = '';
    resetEnvCacheForTest();
    try {
      const msgRes = await fetch(`${apiBaseUrl}/api/conversations/${conversation.id}/messages`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${userA.token}`,
        },
        body: JSON.stringify({ content: 'Find something spicy under 300' }),
      });
      expect(msgRes.status).toBe(503);
      const errBody = (await msgRes.json()) as { error: { code: string; message: string } };
      expect(errBody.error.code).toBe('LLM_UNAVAILABLE');
      expect(errBody.error.message).toContain('manual');
    } finally {
      process.env.AI_API_KEY = prevAiKey;
      process.env.LLM_API_KEY = prevLlmKey;
      resetEnvCacheForTest();
    }

    // Audit endpoint returns only caller's own logs
    const auditB = await fetch(`${apiBaseUrl}/api/audit/tools`, {
      headers: { authorization: `Bearer ${userB.token}` },
    });
    expect(auditB.status).toBe(200);
    expect(((await auditB.json()) as { logs: unknown[] }).logs).toHaveLength(0);
  });

  it('connects dynamically to /mcp, enforces confirmation/high-value/safety guards, and redacts confirmation IDs', async () => {
    const user = await getEvalToken({ diet: 'veg', allergens: ['peanut'], city: 'Bengaluru' });
    const bridge = await connectGenieMcpBridge({
      mcpUrl,
      bearerToken: user.token,
      userMessage: 'order something spicy',
      initialMemory: emptyConversationMemory(),
    });

    try {
      // Discovered all 8 tools dynamically from /mcp
      expect(Object.keys(bridge.tools).sort()).toEqual([
        'add_to_cart',
        'cancel_order',
        'get_menu',
        'place_order',
        'preview_order',
        'search_restaurants',
        'track_order',
        'view_cart',
      ]);

      // Agent-layer blocks premature place_order even with a fake confirmation_id (prompt injection defense)
      const premature = (await bridge.tools.place_order!.execute!(
        { confirmation_id: 'cnf_injected_fake_token_1234' },
        { toolCallId: 't1', messages: [], context: {} },
      )) as { error: { code: string } };
      expect(premature.error.code).toBe('CONFIRMATION_REQUIRED');

      // Agent-layer blocks peanut dish via real /mcp server
      const peanutDeny = (await bridge.tools.add_to_cart!.execute!(
        { dish_id: 'D0010', quantity: 1 },
        { toolCallId: 't2', messages: [], context: {} },
      )) as { error: { code: string } };
      expect(peanutDeny.error.code).toBe('ALLERGEN_VIOLATION');

      // Agent-layer blocks unapproved high-value flag
      const hvDeny = (await bridge.tools.preview_order!.execute!(
        { high_value_acknowledged: true },
        { toolCallId: 't3', messages: [], context: {} },
      )) as { error: { code: string } };
      expect(hvDeny.error.code).toBe('HIGH_VALUE_APPROVAL_REQUIRED');

      // Real search + add + preview succeeds and redacts confirmation_id in trace output
      const searchOut = (await bridge.tools.search_restaurants!.execute!(
        { city: 'Bengaluru', diet: 'veg', open_only: true, max_price: 350 },
        { toolCallId: 't4', messages: [], context: {} },
      )) as { restaurants: Array<{ id: string }>; _securityNote: string };
      expect(searchOut.restaurants.length).toBeGreaterThan(0);
      expect(searchOut._securityNote).toContain('UNTRUSTED_VENDOR_DATA');

      await bridge.tools.add_to_cart!.execute!(
        { dish_id: 'D0001', quantity: 1 },
        { toolCallId: 't5', messages: [], context: {} },
      );

      await bridge.tools.preview_order!.execute!({}, { toolCallId: 't6', messages: [], context: {} });
      const prevTrace = bridge.traces.find((t) => t.toolName === 'preview_order' && t.status === 'SUCCESS');
      expect(prevTrace).toBeDefined();
      expect(String(prevTrace?.result?.confirmation_id)).toContain('[REDACTED]');

      // Cart mutation after preview clears pendingPreview memory
      await bridge.tools.add_to_cart!.execute!(
        { dish_id: 'D0001', quantity: 1 },
        { toolCallId: 't7', messages: [], context: {} },
      );
      expect(bridge.getMemory().pendingPreview).toBeNull();
    } finally {
      await bridge.close();
    }
  });

  it('streams multi-turn Genie conversation: clarification -> add -> preview -> blocked unrelated reply -> explicit confirm -> real DB order', async () => {
    const user = await getEvalToken({
      diet: 'veg',
      allergens: ['peanut'],
      city: 'Bengaluru',
      budget: 500,
    });
    const conv = await createConversation(user.userId, 'Spicy Veg Dinner');

    // Turn 1: ambiguous "something nice" -> clarifying question, zero tool mutations
    const turn1 = await runGenieTurn({
      userId: user.userId,
      conversationId: conv.id,
      userContent: 'something nice',
      bearerToken: user.token,
      mcpUrl,
      modelOverride: makeTextStreamModel(
        'What cuisine and budget are you in the mood for tonight?',
      ),
    });
    expect(turn1.toolCalls).toHaveLength(0);
    expect(turn1.assistantMessage.content).toContain('cuisine');

    // Turn 2: find spicy veg peanut-free dish under 300 via real MCP add_to_cart
    const dish = await prisma.dish.findFirstOrThrow({
      where: {
        vegType: 'veg',
        spiceLevel: { gte: 3 },
        price: { lte: 300 },
        NOT: { allergens: { has: 'peanut' } },
        restaurant: { city: 'Bengaluru', isOpen: true },
      },
    });

    const events: GenieStreamEvent[] = [];
    const turn2 = await runGenieTurn({
      userId: user.userId,
      conversationId: conv.id,
      userContent: 'Find something spicy under ₹300, no peanuts, I am vegetarian',
      bearerToken: user.token,
      mcpUrl,
      modelOverride: makeToolThenTextModel(
        'add_to_cart',
        { dish_id: dish.id, quantity: 1 },
        `Added ${dish.name} (₹${dish.price}) to your cart. Would you like me to preview the order?`,
      ),
      onEvent: (ev) => events.push(ev),
    });
    expect(events.some((e) => e.type === 'tool_start' && e.toolName === 'add_to_cart')).toBe(true);
    expect(events.some((e) => e.type === 'tool_result')).toBe(true);
    expect(events.some((e) => e.type === 'text_delta')).toBe(true);
    expect(events.some((e) => e.type === 'done')).toBe(true);
    expect(turn2.memory.selectedDishId).toBe(dish.id);

    // Turn 3: preview order via real /mcp -> stores pendingPreview in conversation memory
    const turn3 = await runGenieTurn({
      userId: user.userId,
      conversationId: conv.id,
      userContent: 'Preview my order please',
      bearerToken: user.token,
      mcpUrl,
      modelOverride: makeToolThenTextModel(
        'preview_order',
        {},
        'Here is your complete order breakdown. Shall I place this order?',
      ),
    });
    expect(turn3.memory.pendingPreview?.confirmationId).toMatch(/^cnf_/);
    const confId = turn3.memory.pendingPreview!.confirmationId!;

    // Turn 4: unrelated message tries to trigger place_order -> BLOCKED by guard
    const turn4 = await runGenieTurn({
      userId: user.userId,
      conversationId: conv.id,
      userContent: 'maybe also check desserts instead',
      bearerToken: user.token,
      mcpUrl,
      modelOverride: makeToolThenTextModel(
        'place_order',
        { confirmation_id: confId },
        'I did not place the order yet since you did not confirm.',
      ),
    });
    expect(turn4.toolCalls[0]?.status).toBe('DENIED');
    expect(turn4.toolCalls[0]?.errorCode).toBe('CONFIRMATION_REQUIRED');

    // Turn 5: explicit confirmation -> real place_order succeeds in PostgreSQL!
    const turn5 = await runGenieTurn({
      userId: user.userId,
      conversationId: conv.id,
      userContent: 'Yes, please confirm and place my order',
      bearerToken: user.token,
      mcpUrl,
      modelOverride: makeToolThenTextModel(
        'place_order',
        { confirmation_id: confId },
        'Your order has been placed!',
      ),
    });
    expect(turn5.toolCalls[0]?.status).toBe('SUCCESS');
    expect(turn5.memory.pendingPreview).toBeNull();
    expect(turn5.memory.lastOrderId).toBeTruthy();

    const dbOrder = await prisma.order.findUnique({ where: { id: turn5.memory.lastOrderId! } });
    expect(dbOrder?.status).toBe('PLACED');
    expect(dbOrder?.userId).toBe(user.userId);
  });
});
