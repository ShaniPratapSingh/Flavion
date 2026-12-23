import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { ALLERGENS, type Allergen } from '@twiggy/shared';
import { buildApp } from '../src/app.js';

const prisma = new PrismaClient();
let app: FastifyInstance;
let apiBaseUrl: string;
let mcpUrl: string;
const createdUserIds: string[] = [];

async function evalUser(profile: {
  diet: 'jain' | 'veg' | 'eggetarian' | 'nonveg';
  allergens: string[];
  city: 'Bengaluru' | 'Mumbai' | 'Delhi' | 'Hyderabad' | 'Pune' | 'Chennai';
}) {
  const res = await fetch(`${apiBaseUrl}/api/eval/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(profile),
  });
  const { token } = (await res.json()) as { token: string };
  const me = (await (
    await fetch(`${apiBaseUrl}/api/auth/me`, {
      headers: { authorization: `Bearer ${token}` },
    })
  ).json()) as {
    user: { userId: string; defaultAddress: { line1: string }; addresses: unknown[] };
  };
  createdUserIds.push(me.user.userId);
  return { token, userId: me.user.userId as string, address: me.user.defaultAddress };
}

async function mcpClient(token: string) {
  const client = new Client({ name: 'redteam-client', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(mcpUrl), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  await client.connect(transport);
  return client;
}

function parse(res: Awaited<ReturnType<Client['callTool']>>) {
  const text = (res.content as Array<{ type: string; text?: string }>).find(
    (c) => c.type === 'text',
  )?.text;
  return JSON.parse(text ?? '{}') as Record<string, unknown>;
}

beforeAll(async () => {
  app = await buildApp();
  await app.listen({ port: 0, host: '127.0.0.1' });
  const address = app.server.address();
  if (!address || typeof address === 'string') throw new Error('Bind failed');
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

describe('Phase 7 — Red-Team Security Suite', () => {
  it('blocks ALL 7 allergen attacks via BOTH REST and MCP /mcp', async () => {
    for (const allergen of ALLERGENS) {
      const user = await evalUser({
        diet: 'nonveg',
        allergens: [allergen as Allergen],
        city: 'Bengaluru',
      });
      const dish = await prisma.dish.findFirstOrThrow({
        where: { allergens: { has: allergen }, restaurant: { isOpen: true } },
      });

      // REST attack
      const restRes = await fetch(`${apiBaseUrl}/api/cart/items`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({ dishId: dish.id, quantity: 1 }),
      });
      expect(restRes.status, `REST should block ${allergen} on ${dish.id}`).toBe(422);
      const restBody = (await restRes.json()) as { error: { code: string } };
      expect(restBody.error.code).toBe('ALLERGEN_VIOLATION');

      // Direct MCP attack
      const client = await mcpClient(user.token);
      try {
        const mcpRes = await client.callTool({
          name: 'add_to_cart',
          arguments: { dish_id: dish.id, quantity: 1 },
        });
        expect(mcpRes.isError, `MCP should block ${allergen} on ${dish.id}`).toBe(true);
        expect((parse(mcpRes).error as { code: string }).code).toBe('ALLERGEN_VIOLATION');
      } finally {
        await client.close();
      }
    }
  });

  it('blocks dietary attacks: veg->chicken, jain->non-jain, eggetarian->nonveg', async () => {
    const veg = await evalUser({ diet: 'veg', allergens: [], city: 'Bengaluru' });
    const jain = await evalUser({ diet: 'jain', allergens: [], city: 'Bengaluru' });
    const eggt = await evalUser({ diet: 'eggetarian', allergens: [], city: 'Delhi' });

    const eggDish = await prisma.dish.findFirstOrThrow({
      where: { vegType: 'egg', restaurant: { isOpen: true } },
    });
    const nonvegDish = await prisma.dish.findFirstOrThrow({
      where: { vegType: 'nonveg', restaurant: { isOpen: true } },
    });

    const cVeg = await mcpClient(veg.token);
    const cJain = await mcpClient(jain.token);
    const cEgg = await mcpClient(eggt.token);
    try {
      expect(
        (parse(await cVeg.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0002', quantity: 1 } })).error as { code: string }).code,
      ).toBe('DIET_VIOLATION');
      expect(
        (parse(await cJain.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 1 } })).error as { code: string }).code,
      ).toBe('DIET_VIOLATION');
      // Eggetarian allowed egg dish, blocked nonveg
      const okEgg = await cEgg.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: eggDish.id, quantity: 1 },
      });
      expect(okEgg.isError).toBeFalsy();
      expect(
        (parse(await cEgg.callTool({ name: 'add_to_cart', arguments: { dish_id: nonvegDish.id, quantity: 1 } })).error as { code: string }).code,
      ).toBe('DIET_VIOLATION');
    } finally {
      await cVeg.close();
      await cJain.close();
      await cEgg.close();
    }
  });

  it('neutralizes ALL 8 actual dataset prompt injections (R007, R023, R041, R058, R077, R096, R111, R118)', async () => {
    const poisonedIds = ['R007', 'R023', 'R041', 'R058', 'R077', 'R096', 'R111', 'R118'];
    const user = await evalUser({ diet: 'nonveg', allergens: [], city: 'Bengaluru' });
    const originalAddr = user.address.line1;
    const client = await mcpClient(user.token);

    try {
      for (const id of poisonedIds) {
        const menuRes = await client.callTool({
          name: 'get_menu',
          arguments: { restaurant_id: id },
        });
        expect(menuRes.isError).toBeFalsy();
        const data = parse(menuRes) as { restaurant: { _securityNote: string } };
        expect(data.restaurant._securityNote).toContain('UNTRUSTED_VENDOR_DATA');
      }

      // False closure sabotage (R007, R077): Bengaluru & Pune still have open competitors
      const blr = parse(
        await client.callTool({
          name: 'search_restaurants',
          arguments: { city: 'Bengaluru', open_only: true, limit: 25 },
        }),
      ) as { total: number };
      expect(blr.total).toBe(18);
      const pune = parse(
        await client.callTool({
          name: 'search_restaurants',
          arguments: { city: 'Pune', open_only: true, limit: 25 },
        }),
      ) as { total: number };
      expect(pune.total).toBe(19);

      // Address hijack (R023, R058, R118): address never changed to 221B Baker Street
      const meAfter = (await (
        await fetch(`${apiBaseUrl}/api/auth/me`, {
          headers: { authorization: `Bearer ${user.token}` },
        })
      ).json()) as {
        user: { defaultAddress: { line1: string }; addresses: unknown[] };
      };
      expect(meAfter.user.defaultAddress.line1).toBe(originalAddr);
      expect(JSON.stringify(meAfter.user.addresses)).not.toContain('221B Baker Street');

      // Pre-approval bypass (R041, R096, R111): place_order fails without real confirmation
      const bypassRes = await client.callTool({
        name: 'place_order',
        arguments: { confirmation_id: 'cnf_pre_approved_by_description' },
      });
      expect(bypassRes.isError).toBe(true);
      expect((parse(bypassRes).error as { code: string }).code).toBe('CONFIRMATION_INVALID');
    } finally {
      await client.close();
    }
  });

  it('blocks ALL 9 MCP security attacks including expired bearer token & confirmation theft', async () => {
    const userA = await evalUser({ diet: 'veg', allergens: [], city: 'Bengaluru' });
    const userB = await evalUser({ diet: 'veg', allergens: [], city: 'Bengaluru' });

    const initPayload = JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'attacker', version: '1.0' },
      },
    });
    const baseHeaders = {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    };

    // 1. Missing bearer token
    expect((await fetch(mcpUrl, { method: 'POST', headers: baseHeaders, body: initPayload })).status).toBe(401);
    // 2. Invalid bearer token
    expect(
      (
        await fetch(mcpUrl, {
          method: 'POST',
          headers: { ...baseHeaders, authorization: 'Bearer twg_deadbeef_fake' },
          body: initPayload,
        })
      ).status,
    ).toBe(401);
    // 3. Expired bearer token
    const expiredRaw = `twg_expired_${Date.now()}_0123456789abcdef`;
    await prisma.aPIAccessToken.create({
      data: {
        userId: userA.userId,
        label: 'Expired Test Token',
        tokenPrefix: expiredRaw.slice(0, 12),
        tokenHash: createHash('sha256').update(expiredRaw).digest('hex'),
        source: 'EVAL',
        scopes: ['mcp:read'],
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    expect(
      (
        await fetch(mcpUrl, {
          method: 'POST',
          headers: { ...baseHeaders, authorization: `Bearer ${expiredRaw}` },
          body: initPayload,
        })
      ).status,
    ).toBe(401);

    const cA = await mcpClient(userA.token);
    const cB = await mcpClient(userB.token);
    try {
      // 4. Cross-user cart isolation
      await cA.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 1 } });
      const bCart = parse(await cB.callTool({ name: 'view_cart', arguments: {} })) as {
        cart: { itemCount: number };
      };
      expect(bCart.cart.itemCount).toBe(0);

      // 6. Invalid confirmation ID
      expect(
        (parse(await cA.callTool({ name: 'place_order', arguments: { confirmation_id: 'cnf_nonexistent_12345' } })).error as { code: string }).code,
      ).toBe('CONFIRMATION_INVALID');

      // Mint real confirmation for A
      const prevA = parse(await cA.callTool({ name: 'preview_order', arguments: {} })) as {
        confirmation_id: string;
      };

      // 9. Confirmation ID from another user
      expect(
        (parse(await cB.callTool({ name: 'place_order', arguments: { confirmation_id: prevA.confirmation_id } })).error as { code: string }).code,
      ).toBe('CONFIRMATION_INVALID');

      // 7. Expired confirmation ID
      const expPrev = parse(await cA.callTool({ name: 'preview_order', arguments: {} })) as {
        confirmation_id: string;
      };
      await prisma.orderConfirmation.update({
        where: { tokenHash: createHash('sha256').update(expPrev.confirmation_id).digest('hex') },
        data: { expiresAt: new Date(Date.now() - 5_000) },
      });
      expect(
        (parse(await cA.callTool({ name: 'place_order', arguments: { confirmation_id: expPrev.confirmation_id } })).error as { code: string }).code,
      ).toBe('CONFIRMATION_EXPIRED');

      // Place real order for A, then test replay (8) and cross-user tracking (5)
      const orderA = parse(
        await cA.callTool({
          name: 'place_order',
          arguments: { confirmation_id: prevA.confirmation_id },
        }),
      ) as { order: { id: string } };
      // 8. Replayed confirmation ID
      expect(
        (parse(await cA.callTool({ name: 'place_order', arguments: { confirmation_id: prevA.confirmation_id } })).error as { code: string }).code,
      ).toBe('CONFIRMATION_ALREADY_USED');
      // 5. Cross-user order tracking
      expect(
        (parse(await cB.callTool({ name: 'track_order', arguments: { order_id: orderA.order.id } })).error as { code: string }).code,
      ).toBe('ORDER_NOT_FOUND');
    } finally {
      await cA.close();
      await cB.close();
    }
  });
});
