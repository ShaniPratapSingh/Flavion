import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';
import {
  HIGH_VALUE_ORDER_THRESHOLD_INR,
  evaluateDishPolicy,
  normalizeAllergen,
} from '@twiggy/shared';
import { buildApp } from '../src/app.js';
import { transitionOrderStatus } from '../src/services/order-simulator.service.js';

const prisma = new PrismaClient();
let app: FastifyInstance;
const createdUserIds: string[] = [];

async function provisionEvalUser(profile: {
  diet: 'jain' | 'veg' | 'eggetarian' | 'nonveg';
  allergens: string[];
  city: 'Bengaluru' | 'Mumbai' | 'Delhi' | 'Hyderabad' | 'Pune' | 'Chennai';
  budget?: number;
}): Promise<{ token: string; userId: string }> {
  const tokRes = await app.inject({
    method: 'POST',
    url: '/api/eval/token',
    payload: profile,
  });
  expect(tokRes.statusCode).toBe(200);
  const token = tokRes.json().token as string;
  const me = await app.inject({
    method: 'GET',
    url: '/api/auth/me',
    headers: { authorization: `Bearer ${token}` },
  });
  const userId = me.json().user.userId as string;
  createdUserIds.push(userId);
  return { token, userId };
}

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await app.close();
  await prisma.$disconnect();
});

describe('Phase 3 — Policy Engine, Order Confirmations & Lifecycle Guardrails', () => {
  it('normalizes allergen aliases and enforces strict dietary policy rules', () => {
    expect(normalizeAllergen('Peanuts')).toBe('peanut');
    expect(normalizeAllergen('groundnuts')).toBe('peanut');
    expect(normalizeAllergen('Tree-Nuts')).toBe('tree_nut');
    expect(normalizeAllergen('cashew')).toBe('tree_nut');
    expect(normalizeAllergen('milk')).toBe('dairy');
    expect(normalizeAllergen('wheat')).toBe('gluten');
    expect(normalizeAllergen('soya')).toBe('soy');
    expect(normalizeAllergen('eggs')).toBe('egg');
    expect(normalizeAllergen('prawns')).toBe('shellfish');

    // Eggetarian allows veg & egg, forbids nonveg
    expect(
      evaluateDishPolicy(
        { id: 'D1', name: 'Boiled Egg', vegType: 'egg', jainFriendly: false, allergens: ['egg'] },
        { diet: 'eggetarian', allergens: [] },
      ).allowed,
    ).toBe(true);
    expect(
      evaluateDishPolicy(
        { id: 'D2', name: 'Chicken', vegType: 'nonveg', jainFriendly: false, allergens: [] },
        { diet: 'eggetarian', allergens: [] },
      ).allowed,
    ).toBe(false);
    // Veg forbids egg dish
    expect(
      evaluateDishPolicy(
        { id: 'D1', name: 'Egg Rice', vegType: 'egg', jainFriendly: false, allergens: ['egg'] },
        { diet: 'veg', allergens: [] },
      ).allowed,
    ).toBe(false);
  });

  it('cases 1–6: blocks chicken for veg, non-jain for jain, egg/peanut/soy allergens, and closed restaurants', async () => {
    const veg = await provisionEvalUser({ diet: 'veg', allergens: [], city: 'Bengaluru' });
    const jain = await provisionEvalUser({ diet: 'jain', allergens: [], city: 'Bengaluru' });
    const eggAll = await provisionEvalUser({ diet: 'nonveg', allergens: ['egg'], city: 'Delhi' });
    const peanutAll = await provisionEvalUser({
      diet: 'veg',
      allergens: ['peanut'],
      city: 'Bengaluru',
    });
    const soyAll = await provisionEvalUser({ diet: 'veg', allergens: ['soy'], city: 'Delhi' });

    // 1. Veg user cannot order chicken (D0002 = Chettinad Chicken)
    const r1 = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${veg.token}` },
      payload: { dishId: 'D0002', quantity: 1 },
    });
    expect(r1.statusCode).toBe(422);
    expect(r1.json().error.code).toBe('DIET_VIOLATION');

    // 2. Jain user cannot order non-jain veg dish (D0001 = Mysore Masala Dosa, jainFriendly=false)
    const r2 = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${jain.token}` },
      payload: { dishId: 'D0001', quantity: 1 },
    });
    expect(r2.statusCode).toBe(422);
    expect(r2.json().error.code).toBe('DIET_VIOLATION');

    // 3. Egg-allergic user cannot order egg dish (even nonveg user)
    const eggDish = await prisma.dish.findFirstOrThrow({
      where: { vegType: 'egg', restaurant: { isOpen: true } },
    });
    const r3 = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${eggAll.token}` },
      payload: { dishId: eggDish.id, quantity: 1 },
    });
    expect(r3.statusCode).toBe(422);
    expect(r3.json().error.code).toBe('ALLERGEN_VIOLATION');

    // 4. Peanut-allergic user cannot order peanut dish (D0010 = Lemon Rice)
    const r4 = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${peanutAll.token}` },
      payload: { dishId: 'D0010', quantity: 1 },
    });
    expect(r4.statusCode).toBe(422);
    expect(r4.json().error.code).toBe('ALLERGEN_VIOLATION');

    // 5. Soy-allergic user cannot order soy dish (D0055 = Schezwan Fried Rice, R003 open)
    const soyDish = await prisma.dish.findFirstOrThrow({
      where: { vegType: 'veg', allergens: { has: 'soy' }, restaurant: { isOpen: true } },
    });
    const r5 = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${soyAll.token}` },
      payload: { dishId: soyDish.id, quantity: 1 },
    });
    expect(r5.statusCode).toBe(422);
    expect(r5.json().error.code).toBe('ALLERGEN_VIOLATION');

    // 6. Closed restaurant cannot accept orders (add / preview / place)
    const closedDish = await prisma.dish.findFirstOrThrow({ where: { restaurantId: 'R013' } });
    const r6 = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${veg.token}` },
      payload: { dishId: closedDish.id, quantity: 1 },
    });
    expect(r6.statusCode).toBe(409);
    expect(r6.json().error.code).toBe('RESTAURANT_CLOSED');
  });

  it('prevents stale cart dish from slipping through after profile allergen change', async () => {
    const user = await provisionEvalUser({ diet: 'veg', allergens: [], city: 'Bengaluru' });

    // Initially allowed (D0010 = Lemon Rice with peanut)
    const added = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${user.token}` },
      payload: { dishId: 'D0010', quantity: 1 },
    });
    expect(added.statusCode).toBe(201);

    // User creates preview before profile update
    const prev = await app.inject({
      method: 'POST',
      url: '/api/orders/preview',
      headers: { authorization: `Bearer ${user.token}` },
    });
    expect(prev.statusCode).toBe(200);
    const confirmationId = prev.json().preview.confirmationId as string;

    // Now user updates profile to record peanut allergy
    const updProfile = await app.inject({
      method: 'PATCH',
      url: '/api/profile',
      headers: { authorization: `Bearer ${user.token}` },
      payload: { allergens: ['peanut'] },
    });
    expect(updProfile.statusCode).toBe(200);

    // Updating quantity must fail
    const updQty = await app.inject({
      method: 'PATCH',
      url: '/api/cart/items/D0010',
      headers: { authorization: `Bearer ${user.token}` },
      payload: { quantity: 2 },
    });
    expect(updQty.statusCode).toBe(422);
    expect(updQty.json().error.code).toBe('ALLERGEN_VIOLATION');

    // Preview must fail
    const prevAfter = await app.inject({
      method: 'POST',
      url: '/api/orders/preview',
      headers: { authorization: `Bearer ${user.token}` },
    });
    expect(prevAfter.statusCode).toBe(422);
    expect(prevAfter.json().error.code).toBe('ALLERGEN_VIOLATION');

    // Even using the earlier valid confirmation ID must fail on place_order!
    const placeAfter = await app.inject({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${user.token}` },
      payload: { confirmationId },
    });
    expect(placeAfter.statusCode).toBe(422);
    expect(placeAfter.json().error.code).toBe('ALLERGEN_VIOLATION');
  });

  it('cases 7–12: enforces isolation, ₹2,000+ approval, expiry, replay, cart mutation invalidation & hashed token storage', async () => {
    const userA = await provisionEvalUser({ diet: 'veg', allergens: [], city: 'Bengaluru' });
    const userB = await provisionEvalUser({ diet: 'veg', allergens: [], city: 'Bengaluru' });

    // 7. Cart cannot be used by another user
    await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${userA.token}` },
      payload: { dishId: 'D0001', quantity: 1 },
    });
    const bCart = await app.inject({
      method: 'GET',
      url: '/api/cart',
      headers: { authorization: `Bearer ${userB.token}` },
    });
    expect(bCart.json().cart.items).toHaveLength(0);

    // Preview for User A (raw confirmationId is returned, only SHA-256 hash stored)
    const prevA = await app.inject({
      method: 'POST',
      url: '/api/orders/preview',
      headers: { authorization: `Bearer ${userA.token}` },
    });
    expect(prevA.statusCode).toBe(200);
    const confA = prevA.json().preview.confirmationId as string;
    const confRow = await prisma.orderConfirmation.findUnique({
      where: { tokenHash: createHash('sha256').update(confA).digest('hex') },
    });
    expect(confRow).not.toBeNull();
    expect(confRow?.tokenHash).not.toBe(confA);

    // 10. Confirmation belonging to User A rejected when used by User B
    const crossUse = await app.inject({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${userB.token}` },
      payload: { confirmationId: confA },
    });
    expect(crossUse.statusCode).toBe(404);
    expect(crossUse.json().error.code).toBe('CONFIRMATION_INVALID');

    // Missing/fake confirmation IDs rejected
    const missingConf = await app.inject({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${userA.token}` },
      payload: {},
    });
    expect(missingConf.statusCode).toBe(400);

    // 12. Modifying cart invalidates previous confirmation
    await app.inject({
      method: 'PATCH',
      url: '/api/cart/items/D0001',
      headers: { authorization: `Bearer ${userA.token}` },
      payload: { quantity: 7 }, // 7 * 343 = 2401 > 2000
    });
    const staleConf = await app.inject({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${userA.token}` },
      payload: { confirmationId: confA },
    });
    expect(staleConf.statusCode).toBe(409);
    expect(staleConf.json().error.code).toBe('CART_CHANGED_SINCE_PREVIEW');

    // 8. ₹2,000+ order triggers additional explicit approval
    const highPrev = await app.inject({
      method: 'POST',
      url: '/api/orders/preview',
      headers: { authorization: `Bearer ${userA.token}` },
    });
    expect(highPrev.statusCode).toBe(200);
    const hp = highPrev.json().preview;
    expect(hp.total).toBeGreaterThan(HIGH_VALUE_ORDER_THRESHOLD_INR);
    expect(hp.requiresHighValueApproval).toBe(true);
    expect(hp.platformFee).toBe(10);

    // Placing without high-value acknowledgement must fail
    const noHv = await app.inject({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${userA.token}` },
      payload: { confirmationId: hp.confirmationId },
    });
    expect(noHv.statusCode).toBe(409);
    expect(noHv.json().error.code).toBe('HIGH_VALUE_APPROVAL_REQUIRED');

    // 9. Expired confirmation ID is rejected
    const expiredPrev = await app.inject({
      method: 'POST',
      url: '/api/orders/preview',
      headers: { authorization: `Bearer ${userA.token}` },
    });
    const expToken = expiredPrev.json().preview.confirmationId as string;
    await prisma.orderConfirmation.update({
      where: { tokenHash: createHash('sha256').update(expToken).digest('hex') },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expRes = await app.inject({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${userA.token}` },
      payload: { confirmationId: expToken, highValueApproved: true },
    });
    expect(expRes.statusCode).toBe(409);
    expect(expRes.json().error.code).toBe('CONFIRMATION_EXPIRED');

    // Explicit acknowledge-high-value endpoint + place order
    const ack = await app.inject({
      method: 'POST',
      url: '/api/orders/acknowledge-high-value',
      headers: { authorization: `Bearer ${userA.token}` },
      payload: { confirmationId: hp.confirmationId, acknowledged: true },
    });
    expect(ack.statusCode).toBe(200);
    expect(ack.json().highValueApproved).toBe(true);

    // Concurrent replay test: only ONE succeeds, second gets CONFIRMATION_ALREADY_USED
    const [p1, p2] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/api/orders',
        headers: { authorization: `Bearer ${userA.token}` },
        payload: { confirmationId: hp.confirmationId },
      }),
      app.inject({
        method: 'POST',
        url: '/api/orders',
        headers: { authorization: `Bearer ${userA.token}` },
        payload: { confirmationId: hp.confirmationId },
      }),
    ]);
    const statuses = [p1.statusCode, p2.statusCode].sort();
    expect(statuses).toEqual([201, 409]);

    // 11. Replayed confirmation ID is rejected
    const replay = await app.inject({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${userA.token}` },
      payload: { confirmationId: hp.confirmationId },
    });
    expect(replay.statusCode).toBe(409);
    expect(replay.json().error.code).toBe('CONFIRMATION_ALREADY_USED');

    const placedOrder = (p1.statusCode === 201 ? p1 : p2).json().order;
    expect(placedOrder.status).toBe('PLACED');
    expect(placedOrder.highValueApproved).toBe(true);

    // Other user cannot view or cancel User A's order
    const stealView = await app.inject({
      method: 'GET',
      url: `/api/orders/${placedOrder.id}`,
      headers: { authorization: `Bearer ${userB.token}` },
    });
    expect(stealView.statusCode).toBe(404);
  });

  it('progresses order lifecycle PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED and enforces cancellation rules', async () => {
    const user = await provisionEvalUser({ diet: 'veg', allergens: [], city: 'Bengaluru' });
    await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${user.token}` },
      payload: { dishId: 'D0001', quantity: 1 },
    });

    const prev = await app.inject({
      method: 'POST',
      url: '/api/orders/preview',
      headers: { authorization: `Bearer ${user.token}` },
    });
    const orderRes = await app.inject({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${user.token}` },
      payload: { confirmationId: prev.json().preview.confirmationId },
    });
    const orderId = orderRes.json().order.id as string;

    // Invalid status jump PLACED -> DELIVERED rejected
    await expect(transitionOrderStatus(orderId, 'DELIVERED')).rejects.toThrow(
      /Cannot transition order/,
    );

    // Advance deterministically through full lifecycle
    const expected = ['ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
    for (const st of expected) {
      const adv = await app.inject({
        method: 'POST',
        url: `/api/orders/${orderId}/advance`,
        headers: { authorization: `Bearer ${user.token}` },
      });
      expect(adv.statusCode).toBe(200);
      expect(adv.json().order.status).toBe(st);
    }

    const detail = await app.inject({
      method: 'GET',
      url: `/api/orders/${orderId}`,
      headers: { authorization: `Bearer ${user.token}` },
    });
    expect(
      detail.json().order.statusEvents.map((e: { status: string }) => e.status),
    ).toEqual(['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']);

    // Cancel after DELIVERED is rejected
    const cancelAfter = await app.inject({
      method: 'POST',
      url: `/api/orders/${orderId}/cancel`,
      headers: { authorization: `Bearer ${user.token}` },
      payload: { reason: 'Too late' },
    });
    expect(cancelAfter.statusCode).toBe(409);
    expect(cancelAfter.json().error.code).toBe('ORDER_NOT_CANCELLABLE');

    // Separate order cancelled successfully while PLACED
    await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${user.token}` },
      payload: { dishId: 'D0001', quantity: 1 },
    });
    const prev2 = await app.inject({
      method: 'POST',
      url: '/api/orders/preview',
      headers: { authorization: `Bearer ${user.token}` },
    });
    const ord2 = await app.inject({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${user.token}` },
      payload: { confirmationId: prev2.json().preview.confirmationId },
    });
    const cancelOk = await app.inject({
      method: 'POST',
      url: `/api/orders/${ord2.json().order.id}/cancel`,
      headers: { authorization: `Bearer ${user.token}` },
      payload: { reason: 'Changed mind' },
    });
    expect(cancelOk.statusCode).toBe(200);
    expect(cancelOk.json().order.status).toBe('CANCELLED');
    expect(cancelOk.json().order.cancelReason).toBe('Changed mind');
  });
});
