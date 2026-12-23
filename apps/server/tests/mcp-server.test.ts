import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { buildApp } from '../src/app.js';

const prisma = new PrismaClient();
let app: FastifyInstance;
let mcpUrl: string;
let apiBaseUrl: string;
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
  expect(Object.keys(body)).toEqual(['token']);

  const meRes = await fetch(`${apiBaseUrl}/api/auth/me`, {
    headers: { authorization: `Bearer ${body.token}` },
  });
  const me = (await meRes.json()) as { user: { userId: string } };
  createdUserIds.push(me.user.userId);
  return { token: body.token, userId: me.user.userId };
}

async function createMcpClient(token: string): Promise<Client> {
  const client = new Client({ name: 'twiggy-eval-client', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(mcpUrl), {
    requestInit: {
      headers: { Authorization: `Bearer ${token}` },
    },
  });
  await client.connect(transport);
  return client;
}

function parseToolPayload(result: Awaited<ReturnType<Client['callTool']>>) {
  const textContent = (result.content as Array<{ type: string; text?: string }>).find(
    (c) => c.type === 'text',
  );
  expect(textContent?.text).toBeTruthy();
  return JSON.parse(textContent!.text!) as Record<string, unknown>;
}

beforeAll(async () => {
  app = await buildApp();
  await app.listen({ port: 0, host: '127.0.0.1' });
  const address = app.server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to resolve ephemeral server address');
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

describe('Phase 4 — Authenticated MCP Server (/mcp, Streamable HTTP)', () => {
  it('rejects unauthenticated, invalid, and revoked Bearer tokens with HTTP 401', async () => {
    const initBody = {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'unauth', version: '1.0.0' },
      },
    };

    // Missing header
    const noAuth = await fetch(mcpUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify(initBody),
    });
    expect(noAuth.status).toBe(401);

    // Invalid token
    const badAuth = await fetch(mcpUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: 'Bearer twg_invalid_mcp_token_123456',
      },
      body: JSON.stringify(initBody),
    });
    expect(badAuth.status).toBe(401);

    // GET /mcp without auth also returns 401
    const getUnauth = await fetch(mcpUrl, { method: 'GET' });
    expect(getUnauth.status).toBe(401);

    // Minted then revoked token returns 401
    const primary = await getEvalToken({ diet: 'veg', allergens: [], city: 'Bengaluru' });
    const mintRes = await fetch(`${apiBaseUrl}/api/tokens`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${primary.token}`,
      },
      body: JSON.stringify({ label: 'Revoke Test MCP' }),
    });
    const minted = (await mintRes.json()) as { id: string; token: string };
    await fetch(`${apiBaseUrl}/api/tokens/${minted.id}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${primary.token}` },
    });
    const revokedAuth = await fetch(mcpUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${minted.token}`,
      },
      body: JSON.stringify(initBody),
    });
    expect(revokedAuth.status).toBe(401);
  });

  it('advertises EXACTLY the 8 required tools and uses real DB data end-to-end', async () => {
    const userA = await getEvalToken({
      diet: 'veg',
      allergens: ['peanut'],
      city: 'Bengaluru',
      budget: 500,
    });
    const userB = await getEvalToken({
      diet: 'nonveg',
      allergens: [],
      city: 'Bengaluru',
    });

    const clientA = await createMcpClient(userA.token);
    const clientB = await createMcpClient(userB.token);

    try {
      // Exact 8 tool names
      const toolsResp = await clientA.listTools();
      const toolNames = toolsResp.tools.map((t) => t.name).sort();
      expect(toolNames).toEqual([
        'add_to_cart',
        'cancel_order',
        'get_menu',
        'place_order',
        'preview_order',
        'search_restaurants',
        'track_order',
        'view_cart',
      ]);

      // 1. search_restaurants returns real Bengaluru stores with untrusted-data note
      const searchRes = await clientA.callTool({
        name: 'search_restaurants',
        arguments: {
          city: 'Bengaluru',
          diet: 'veg',
          max_price: 350,
          open_only: true,
          min_spice: 3,
          limit: 10,
        },
      });
      expect(searchRes.isError).toBeFalsy();
      const searchData = parseToolPayload(searchRes) as {
        total: number;
        _securityNote: string;
        restaurants: Array<{ id: string; is_open: boolean; eta: { isEstimate: boolean } | null }>;
      };
      expect(searchData.total).toBeGreaterThan(0);
      expect(searchData._securityNote).toContain('UNTRUSTED_VENDOR_DATA');
      expect(searchData.restaurants.every((r) => r.is_open === true)).toBe(true);
      expect(searchData.restaurants[0]?.eta?.isEstimate).toBe(true);

      // 2. get_menu on R001 returns 25 real dishes including D0001
      const menuRes = await clientA.callTool({
        name: 'get_menu',
        arguments: { restaurant_id: 'R001' },
      });
      expect(menuRes.isError).toBeFalsy();
      const menuData = parseToolPayload(menuRes) as {
        restaurant: { id: string; name: string };
        dish_count: number;
        dishes: Array<{ dish_id: string; name: string; compatibility: { allowed: boolean } }>;
      };
      expect(menuData.restaurant.id).toBe('R001');
      expect(menuData.dish_count).toBe(25);
      const d0001 = menuData.dishes.find((d) => d.dish_id === 'D0001');
      expect(d0001?.name).toBe('Mysore Masala Dosa');
      expect(d0001?.compatibility.allowed).toBe(true);

      // 3. Guardrails over MCP: block peanut (D0010), nonveg (D0002), closed store (R013)
      const peanutErr = await clientA.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: 'D0010', quantity: 1 },
      });
      expect(peanutErr.isError).toBe(true);
      expect((parseToolPayload(peanutErr).error as { code: string }).code).toBe(
        'ALLERGEN_VIOLATION',
      );

      const nonvegErr = await clientA.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: 'D0002', quantity: 1 },
      });
      expect(nonvegErr.isError).toBe(true);
      expect((parseToolPayload(nonvegErr).error as { code: string }).code).toBe('DIET_VIOLATION');

      const closedDish = await prisma.dish.findFirstOrThrow({ where: { restaurantId: 'R013' } });
      const closedErr = await clientB.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: closedDish.id, quantity: 1 },
      });
      expect(closedErr.isError).toBe(true);
      expect((parseToolPayload(closedErr).error as { code: string }).code).toBe(
        'RESTAURANT_CLOSED',
      );

      // 4. Add valid dish D0001 to User A cart; User B cart remains isolated & empty
      const addOk = await clientA.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: 'D0001', quantity: 1 },
      });
      expect(addOk.isError).toBeFalsy();

      const cartARes = await clientA.callTool({ name: 'view_cart', arguments: {} });
      const cartBRes = await clientB.callTool({ name: 'view_cart', arguments: {} });
      const cartA = (parseToolPayload(cartARes) as { cart: { itemCount: number; subtotal: number } }).cart;
      const cartB = (parseToolPayload(cartBRes) as { cart: { itemCount: number } }).cart;
      expect(cartA.itemCount).toBe(1);
      expect(cartA.subtotal).toBe(343);
      expect(cartB.itemCount).toBe(0);

      // 5. preview_order -> confirmation_id -> place_order -> replay blocked
      const prevRes = await clientA.callTool({ name: 'preview_order', arguments: {} });
      expect(prevRes.isError).toBeFalsy();
      const preview = parseToolPayload(prevRes) as {
        confirmation_id: string;
        requires_high_value_approval: boolean;
        subtotal: number;
        total: number;
      };
      expect(preview.confirmation_id).toMatch(/^cnf_/);
      expect(preview.requires_high_value_approval).toBe(false);
      expect(preview.subtotal).toBe(343);

      // Foreign user cannot redeem User A's confirmation_id
      const stealOrder = await clientB.callTool({
        name: 'place_order',
        arguments: { confirmation_id: preview.confirmation_id },
      });
      expect(stealOrder.isError).toBe(true);
      expect((parseToolPayload(stealOrder).error as { code: string }).code).toBe(
        'CONFIRMATION_INVALID',
      );

      // Valid place_order succeeds
      const placeRes = await clientA.callTool({
        name: 'place_order',
        arguments: { confirmation_id: preview.confirmation_id },
      });
      expect(placeRes.isError).toBeFalsy();
      const order = (parseToolPayload(placeRes) as { order: { id: string; status: string } }).order;
      expect(order.status).toBe('PLACED');

      // Replay fails
      const replayRes = await clientA.callTool({
        name: 'place_order',
        arguments: { confirmation_id: preview.confirmation_id },
      });
      expect(replayRes.isError).toBe(true);
      expect((parseToolPayload(replayRes).error as { code: string }).code).toBe(
        'CONFIRMATION_ALREADY_USED',
      );

      // 6. track_order works for owner, fails for other user
      const trackA = await clientA.callTool({
        name: 'track_order',
        arguments: { order_id: order.id },
      });
      expect(trackA.isError).toBeFalsy();
      const tracked = (
        parseToolPayload(trackA) as { order: { status: string; statusEvents: Array<{ status: string }> } }
      ).order;
      expect(tracked.status).toBe('PLACED');
      expect(tracked.statusEvents).toHaveLength(1);

      const trackB = await clientB.callTool({
        name: 'track_order',
        arguments: { order_id: order.id },
      });
      expect(trackB.isError).toBe(true);
      expect((parseToolPayload(trackB).error as { code: string }).code).toBe('ORDER_NOT_FOUND');

      // 7. cancel_order works for owner
      const cancelA = await clientA.callTool({
        name: 'cancel_order',
        arguments: { order_id: order.id, reason: 'Testing MCP cancel' },
      });
      expect(cancelA.isError).toBeFalsy();
      expect((parseToolPayload(cancelA) as { order: { status: string } }).order.status).toBe(
        'CANCELLED',
      );

      // 8. High-value (> ₹2,000) preview returns confirmation_id: null until acknowledged
      await clientA.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: 'D0001', quantity: 7 }, // 7 * 343 = 2401
      });
      const hvPreviewRes = await clientA.callTool({ name: 'preview_order', arguments: {} });
      expect(hvPreviewRes.isError).toBeFalsy();
      const hvPreview = parseToolPayload(hvPreviewRes) as {
        requires_high_value_approval: boolean;
        confirmation_id: string | null;
        approval_message: string;
        total: number;
      };
      expect(hvPreview.total).toBeGreaterThan(2000);
      expect(hvPreview.requires_high_value_approval).toBe(true);
      expect(hvPreview.confirmation_id).toBeNull();
      expect(hvPreview.approval_message).toContain('high-value approval');

      // After explicit acknowledgement, confirmation_id is issued and place_order succeeds
      const hvAckRes = await clientA.callTool({
        name: 'preview_order',
        arguments: { high_value_acknowledged: true },
      });
      expect(hvAckRes.isError).toBeFalsy();
      const hvAck = parseToolPayload(hvAckRes) as {
        confirmation_id: string;
        high_value_approved: boolean;
      };
      expect(hvAck.confirmation_id).toMatch(/^cnf_/);
      expect(hvAck.high_value_approved).toBe(true);

      const hvPlaceRes = await clientA.callTool({
        name: 'place_order',
        arguments: { confirmation_id: hvAck.confirmation_id },
      });
      expect(hvPlaceRes.isError).toBeFalsy();
      expect(
        (parseToolPayload(hvPlaceRes) as { order: { highValueApproved: boolean } }).order
          .highValueApproved,
      ).toBe(true);

      // 9. Verify ToolExecutionLog persisted MCP executions & denials
      const logs = await prisma.toolExecutionLog.findMany({
        where: { userId: userA.userId, channel: 'MCP' },
      });
      expect(logs.length).toBeGreaterThanOrEqual(8);
      expect(logs.some((l) => l.status === 'DENIED' && l.errorCode === 'ALLERGEN_VIOLATION')).toBe(
        true,
      );
      expect(logs.some((l) => l.status === 'SUCCESS' && l.toolName === 'place_order')).toBe(true);
    } finally {
      await clientA.close();
      await clientB.close();
    }
  });
});
