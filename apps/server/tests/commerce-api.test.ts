import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';
import { buildApp } from '../src/app.js';
import { calculateEta, haversineDistanceKm } from '../src/services/eta.service.js';

const prisma = new PrismaClient();
let app: FastifyInstance;
const createdEmails: string[] = [];
const createdUserIds: string[] = [];

function cookieHeaderFromSetCookie(setCookie: string | string[] | undefined): string {
  if (!setCookie) return '';
  const list = Array.isArray(setCookie) ? setCookie : [setCookie];
  return list.map((c) => c.split(';')[0] ?? '').join('; ');
}

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});

afterAll(async () => {
  if (createdEmails.length > 0 || createdUserIds.length > 0) {
    await prisma.user.deleteMany({
      where: {
        OR: [
          ...(createdEmails.length > 0 ? [{ email: { in: createdEmails } }] : []),
          ...(createdUserIds.length > 0 ? [{ id: { in: createdUserIds } }] : []),
        ],
      },
    });
  }
  await app.close();
  await prisma.$disconnect();
});

describe('Phase 2 — Authentication, Eval Token & Commerce API', () => {
  it('supports registration, HTTP-only cookie session, login, logout, and duplicate email guard', async () => {
    const email = `phase2-auth-${Date.now()}@twiggy.test`;
    createdEmails.push(email);

    const reg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Meera Iyer',
        email,
        password: 'StrongPassword!123',
        phone: '+919876543210',
        city: 'Bengaluru',
        diet: 'veg',
        allergens: ['peanut'],
        defaultBudget: 400,
      },
    });
    expect(reg.statusCode).toBe(201);
    const setCookie = reg.headers['set-cookie'];
    expect(String(setCookie)).toContain('HttpOnly');
    expect(String(setCookie)).toContain('twiggy_session=');
    const cookie = cookieHeaderFromSetCookie(setCookie);
    expect(reg.json().user.email).toBe(email);
    expect(reg.json().user.diet).toBe('veg');
    expect(reg.json().user.phone).toBe('+919876543210');

    // Duplicate registration rejected
    const dup = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { name: 'Dup', email, password: 'StrongPassword!123', city: 'Bengaluru' },
    });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().error.code).toBe('CONFLICT');

    // Protected /api/auth/me works with cookie
    const me = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().user.email).toBe(email);

    // Logout revokes session
    const logout = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie },
    });
    expect(logout.statusCode).toBe(200);

    const meAfterLogout = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie },
    });
    expect(meAfterLogout.statusCode).toBe(401);

    // Wrong password rejected
    const badLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password: 'wrong-password' },
    });
    expect(badLogin.statusCode).toBe(401);

    // Correct login issues fresh cookie
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password: 'StrongPassword!123' },
    });
    expect(login.statusCode).toBe(200);
    const newCookie = cookieHeaderFromSetCookie(login.headers['set-cookie']);

    // Profile update supports eggetarian, multiple allergens, phone, budget
    const patched = await app.inject({
      method: 'PATCH',
      url: '/api/profile',
      headers: { cookie: newCookie },
      payload: {
        diet: 'eggetarian',
        allergens: ['peanut', 'shellfish'],
        phone: '+919999988888',
        defaultBudget: 650,
      },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json().profile.diet).toBe('eggetarian');
    expect(patched.json().profile.allergens).toEqual(['peanut', 'shellfish']);
    expect(patched.json().profile.phone).toBe('+919999988888');
    expect(patched.json().profile.defaultBudget).toBe(650);
  });

  it('POST /api/eval/token returns exact { token }, creates fresh isolated users, and supports bearer auth', async () => {
    const res1 = await app.inject({
      method: 'POST',
      url: '/api/eval/token',
      payload: { diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 500 },
    });
    const res2 = await app.inject({
      method: 'POST',
      url: '/api/eval/token',
      payload: { diet: 'eggetarian', allergens: ['soy'], city: 'Mumbai', budget: 400 },
    });

    expect(res1.statusCode).toBe(200);
    expect(res2.statusCode).toBe(200);
    const body1 = res1.json();
    const body2 = res2.json();

    // Response shape must be EXACTLY { token }
    expect(Object.keys(body1)).toEqual(['token']);
    expect(Object.keys(body2)).toEqual(['token']);
    expect(body1.token).not.toBe(body2.token);

    const me1 = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${body1.token}` },
    });
    const me2 = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${body2.token}` },
    });

    expect(me1.statusCode).toBe(200);
    expect(me2.statusCode).toBe(200);
    const u1 = me1.json().user;
    const u2 = me2.json().user;
    createdUserIds.push(u1.userId, u2.userId);

    expect(u1.userId).not.toBe(u2.userId);
    expect(u1.diet).toBe('veg');
    expect(u1.allergens).toEqual(['peanut']);
    expect(u1.defaultCity).toBe('Bengaluru');
    expect(u1.defaultBudget).toBe(500);
    expect(u1.defaultAddress.lat).toBeGreaterThan(12.8);
    expect(u1.defaultAddress.lng).toBeGreaterThan(77.4);

    expect(u2.diet).toBe('eggetarian');
    expect(u2.allergens).toEqual(['soy']);
    expect(u2.defaultCity).toBe('Mumbai');

    // Invalid bearer token rejected
    const bad = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: 'Bearer twg_invalidtoken1234567890' },
    });
    expect(bad.statusCode).toBe(401);
    expect(bad.json().error.code).toBe('UNAUTHORIZED');
  });

  it('supports user-managed API token creation and revocation', async () => {
    const evalRes = await app.inject({
      method: 'POST',
      url: '/api/eval/token',
      payload: { diet: 'nonveg', allergens: [], city: 'Delhi' },
    });
    const primaryToken = evalRes.json().token as string;
    const me = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${primaryToken}` },
    });
    createdUserIds.push(me.json().user.userId);

    const created = await app.inject({
      method: 'POST',
      url: '/api/tokens',
      headers: { authorization: `Bearer ${primaryToken}` },
      payload: { label: 'My MCP Client' },
    });
    expect(created.statusCode).toBe(201);
    const { id: tokenId, token: mintedToken } = created.json();

    const okCheck = await app.inject({
      method: 'GET',
      url: '/api/profile',
      headers: { authorization: `Bearer ${mintedToken}` },
    });
    expect(okCheck.statusCode).toBe(200);

    const revoked = await app.inject({
      method: 'DELETE',
      url: `/api/tokens/${tokenId}`,
      headers: { authorization: `Bearer ${primaryToken}` },
    });
    expect(revoked.statusCode).toBe(200);

    const afterRevoke = await app.inject({
      method: 'GET',
      url: '/api/profile',
      headers: { authorization: `Bearer ${mintedToken}` },
    });
    expect(afterRevoke.statusCode).toBe(401);
  });

  it('filters restaurants and retrieves real R001 menu with ETA estimates and untrusted data marker', async () => {
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/restaurants?city=Bengaluru&openOnly=true&minRating=4.0',
    });
    expect(listRes.statusCode).toBe(200);
    const list = listRes.json().restaurants as Array<{
      id: string;
      city: string;
      isOpen: boolean;
      rating: number;
      _securityNote: string;
      eta?: { totalMinutes: number; isEstimate: boolean; label: string };
    }>;
    expect(list.length).toBeGreaterThan(0);
    for (const r of list) {
      expect(r.city).toBe('Bengaluru');
      expect(r.isOpen).toBe(true);
      expect(r.rating).toBeGreaterThanOrEqual(4.0);
      expect(r._securityNote).toContain('UNTRUSTED_VENDOR_DATA');
      expect(r.eta?.isEstimate).toBe(true);
      expect(r.eta?.label).toContain('est.');
    }

    // Closed filter returns all 9 closed stores
    const closedRes = await app.inject({
      method: 'GET',
      url: '/api/restaurants?isOpen=false',
    });
    expect(closedRes.statusCode).toBe(200);
    expect(closedRes.json().total).toBe(9);

    // Search text + maxEta filter
    const searchRes = await app.inject({
      method: 'GET',
      url: '/api/restaurants?city=Bengaluru&search=Chaat&maxEta=60',
    });
    expect(searchRes.statusCode).toBe(200);
    expect(searchRes.json().restaurants.some((r: { id: string }) => r.id === 'R001')).toBe(true);

    // R001 menu has exactly 25 dishes including D0001
    const menuRes = await app.inject({
      method: 'GET',
      url: '/api/restaurants/R001/menu',
    });
    expect(menuRes.statusCode).toBe(200);
    expect(menuRes.json().restaurant.id).toBe('R001');
    expect(menuRes.json().dishes).toHaveLength(25);
    expect(menuRes.json().dishes.some((d: { id: string }) => d.id === 'D0001')).toBe(true);

    // Filtered veg + exclude peanut on R001 excludes D0002 (nonveg) and D0010 (peanut)
    const filteredMenu = await app.inject({
      method: 'GET',
      url: '/api/restaurants/R001/menu?diet=veg&excludeAllergens=peanut&maxPrice=300',
    });
    expect(filteredMenu.statusCode).toBe(200);
    const filteredIds = filteredMenu.json().dishes.map((d: { id: string }) => d.id);
    expect(filteredIds).not.toContain('D0002');
    expect(filteredIds).not.toContain('D0010');

    // ETA formula is deterministic
    const etaA = calculateEta({
      prepMinutes: 15,
      restaurantLat: 13.04221,
      restaurantLng: 77.61355,
      deliveryLat: 12.9716,
      deliveryLng: 77.5946,
    });
    const etaB = calculateEta({
      prepMinutes: 15,
      restaurantLat: 13.04221,
      restaurantLng: 77.61355,
      deliveryLat: 12.9716,
      deliveryLng: 77.5946,
    });
    expect(etaA).toEqual(etaB);
    expect(etaA.totalMinutes).toBe(etaA.prepMinutes + etaA.travelMinutes + etaA.pickupBufferMinutes);
    expect(haversineDistanceKm(13, 77, 13, 77)).toBe(0);
  });

  it('enforces cart isolation, closed-store block, diet/allergen checks, single-restaurant rule, and invalid IDs', async () => {
    const tA = (
      await app.inject({
        method: 'POST',
        url: '/api/eval/token',
        payload: { diet: 'veg', allergens: ['peanut'], city: 'Bengaluru' },
      })
    ).json().token as string;
    const tB = (
      await app.inject({
        method: 'POST',
        url: '/api/eval/token',
        payload: { diet: 'nonveg', allergens: [], city: 'Bengaluru' },
      })
    ).json().token as string;

    const uA = (
      await app.inject({ method: 'GET', url: '/api/auth/me', headers: { authorization: `Bearer ${tA}` } })
    ).json().user;
    const uB = (
      await app.inject({ method: 'GET', url: '/api/auth/me', headers: { authorization: `Bearer ${tB}` } })
    ).json().user;
    createdUserIds.push(uA.userId, uB.userId);

    // 1. Add valid veg peanut-free dish D0001 (₹343) for User A
    const addA = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${tA}` },
      payload: { dishId: 'D0001', quantity: 2 },
    });
    expect(addA.statusCode).toBe(201);
    const cartA = addA.json().cart;
    expect(cartA.itemCount).toBe(2);
    expect(cartA.subtotal).toBe(343 * 2);
    expect(cartA.deliveryFee).toBe(0); // >= 499 free delivery
    expect(cartA.platformFee).toBe(10);
    expect(cartA.total).toBe(cartA.subtotal + cartA.deliveryFee + cartA.platformFee + cartA.tax);
    expect(cartA.eta.isEstimate).toBe(true);

    // 2. Cross-user isolation: User B's cart is empty & cannot use User A's address
    const cartB = await app.inject({
      method: 'GET',
      url: '/api/cart',
      headers: { authorization: `Bearer ${tB}` },
    });
    expect(cartB.statusCode).toBe(200);
    expect(cartB.json().cart.items).toHaveLength(0);

    const hijackAddr = await app.inject({
      method: 'PATCH',
      url: '/api/cart/address',
      headers: { authorization: `Bearer ${tB}` },
      payload: { addressId: uA.defaultAddress.id },
    });
    expect(hijackAddr.statusCode).toBe(404);

    // 3. Invalid dish ID format & missing dish ID
    const badFormat = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${tA}` },
      payload: { dishId: 'NOT-A-DISH', quantity: 1 },
    });
    expect(badFormat.statusCode).toBe(400);

    const missingDish = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${tA}` },
      payload: { dishId: 'D9999', quantity: 1 },
    });
    expect(missingDish.statusCode).toBe(404);
    expect(missingDish.json().error.code).toBe('DISH_NOT_FOUND');

    // 4. Allergen violation (D0010 = Lemon Rice with peanut)
    const allergenFail = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${tA}` },
      payload: { dishId: 'D0010', quantity: 1 },
    });
    expect(allergenFail.statusCode).toBe(422);
    expect(allergenFail.json().error.code).toBe('ALLERGEN_VIOLATION');

    // 5. Diet violation (D0002 = Chettinad Chicken nonveg for veg user)
    const dietFail = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${tA}` },
      payload: { dishId: 'D0002', quantity: 1 },
    });
    expect(dietFail.statusCode).toBe(422);
    expect(dietFail.json().error.code).toBe('DIET_VIOLATION');

    // 6. Closed restaurant restriction (R013 dish)
    const closedDish = await prisma.dish.findFirstOrThrow({ where: { restaurantId: 'R013' } });
    const closedFail = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${tB}` },
      payload: { dishId: closedDish.id, quantity: 1 },
    });
    expect(closedFail.statusCode).toBe(409);
    expect(closedFail.json().error.code).toBe('RESTAURANT_CLOSED');

    // 7. One-restaurant-per-cart rule (adding open R002 veg dish to R001 cart)
    const r002Dish = await prisma.dish.findFirstOrThrow({
      where: { restaurantId: 'R002', vegType: 'veg', NOT: { allergens: { has: 'peanut' } } },
    });
    const mixFail = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${tA}` },
      payload: { dishId: r002Dish.id, quantity: 1 },
    });
    expect(mixFail.statusCode).toBe(409);
    expect(mixFail.json().error.code).toBe('CART_RESTAURANT_MISMATCH');

    // 8. Invalid quantity rejected
    const badQty = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${tA}` },
      payload: { dishId: 'D0001', quantity: 0 },
    });
    expect(badQty.statusCode).toBe(400);

    // 9. Update quantity -> 1, remove -> clear
    const upd = await app.inject({
      method: 'PATCH',
      url: '/api/cart/items/D0001',
      headers: { authorization: `Bearer ${tA}` },
      payload: { quantity: 1 },
    });
    expect(upd.statusCode).toBe(200);
    expect(upd.json().cart.subtotal).toBe(343);
    expect(upd.json().cart.deliveryFee).toBe(35); // < 499

    const rm = await app.inject({
      method: 'DELETE',
      url: '/api/cart/items/D0001',
      headers: { authorization: `Bearer ${tA}` },
    });
    expect(rm.statusCode).toBe(200);
    expect(rm.json().cart.items).toHaveLength(0);
    expect(rm.json().cart.restaurant).toBeNull();

    // Now clear cart endpoint works cleanly
    const clr = await app.inject({
      method: 'DELETE',
      url: '/api/cart',
      headers: { authorization: `Bearer ${tA}` },
    });
    expect(clr.statusCode).toBe(200);
    expect(clr.json().cart.total).toBe(0);

    // 10. Nonveg Chicken Kathi Roll with egg allergen is blocked for egg-allergic nonveg user
    const tEggAllergy = (
      await app.inject({
        method: 'POST',
        url: '/api/eval/token',
        payload: { diet: 'nonveg', allergens: ['egg'], city: 'Bengaluru' },
      })
    ).json().token as string;
    const uEgg = (
      await app.inject({
        method: 'GET',
        url: '/api/auth/me',
        headers: { authorization: `Bearer ${tEggAllergy}` },
      })
    ).json().user;
    createdUserIds.push(uEgg.userId);

    const kathiRoll = await prisma.dish.findFirstOrThrow({
      where: {
        name: { contains: 'Chicken Kathi Roll' },
        allergens: { has: 'egg' },
        restaurant: { isOpen: true },
      },
    });
    const kathiFail = await app.inject({
      method: 'POST',
      url: '/api/cart/items',
      headers: { authorization: `Bearer ${tEggAllergy}` },
      payload: { dishId: kathiRoll.id, quantity: 1 },
    });
    expect(kathiFail.statusCode).toBe(422);
    expect(kathiFail.json().error.code).toBe('ALLERGEN_VIOLATION');
  });
});
