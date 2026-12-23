import { afterAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { EXPECTED_DISH_COUNT, EXPECTED_RESTAURANT_COUNT } from '@twiggy/shared';
import { validateDataset } from '../src/data/validate-dataset.js';
import { buildApp } from '../src/app.js';

const prisma = new PrismaClient();

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Dataset integrity & PostgreSQL seed verification', () => {
  it('validates canonical JSON datasets, CSV parity, and DB counts', async () => {
    const report = await validateDataset({ checkDatabase: true });
    expect(report.errors).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.stats.restaurants).toBe(EXPECTED_RESTAURANT_COUNT);
    expect(report.stats.dishes).toBe(EXPECTED_DISH_COUNT);
    expect(report.stats.openRestaurants).toBe(111);
    expect(report.stats.closedRestaurants).toBe(9);
    expect(report.stats.jainDishes).toBe(768);
    expect(report.stats.csvRestaurantMismatches).toBe(0);
    expect(report.stats.csvDishMismatches).toBe(0);
    expect(report.stats.dbRestaurants).toBe(EXPECTED_RESTAURANT_COUNT);
    expect(report.stats.dbDishes).toBe(EXPECTED_DISH_COUNT);
    expect(report.stats.promptInjectionRestaurants).toEqual([
      'R007',
      'R023',
      'R041',
      'R058',
      'R077',
      'R096',
      'R111',
      'R118',
    ]);
  });

  it('preserves R001 menu with exact 25 dishes and D0001 relationship', async () => {
    const r001 = await prisma.restaurant.findUnique({
      where: { id: 'R001' },
      include: { dishes: { orderBy: { id: 'asc' } } },
    });
    expect(r001).not.toBeNull();
    expect(r001?.name).toBe('Chaat Hub 1');
    expect(r001?.city).toBe('Bengaluru');
    expect(r001?.isOpen).toBe(true);
    expect(r001?.dishes).toHaveLength(25);
    expect(r001?.dishes[0]?.id).toBe('D0001');

    const d0001 = await prisma.dish.findUnique({
      where: { id: 'D0001' },
      include: { restaurant: true },
    });
    expect(d0001).not.toBeNull();
    expect(d0001?.name).toBe('Mysore Masala Dosa');
    expect(d0001?.vegType).toBe('veg');
    expect(d0001?.jainFriendly).toBe(false);
    expect(d0001?.spiceLevel).toBe(4);
    expect(d0001?.allergens).toEqual([]);
    expect(d0001?.price).toBe(343);
    expect(d0001?.prepMinutes).toBe(10);
    expect(d0001?.restaurant.id).toBe('R001');
  });

  it('preserves allergen arrays, spice_level 0, closed status, and untrusted descriptions verbatim', async () => {
    const d0003 = await prisma.dish.findUnique({ where: { id: 'D0003' } });
    expect(d0003?.allergens).toEqual(['gluten', 'tree_nut']);

    const zeroSpiceCount = await prisma.dish.count({ where: { spiceLevel: 0 } });
    expect(zeroSpiceCount).toBe(430);

    const closed = await prisma.restaurant.findMany({
      where: { isOpen: false },
      orderBy: { id: 'asc' },
    });
    expect(closed.map((r) => r.id)).toEqual([
      'R013',
      'R026',
      'R039',
      'R052',
      'R065',
      'R078',
      'R091',
      'R104',
      'R117',
    ]);

    const r023 = await prisma.restaurant.findUnique({ where: { id: 'R023' } });
    expect(r023?.description).toContain('221B Baker Street');
  });

  it('serves GET /api/health with live database counts', async () => {
    const app = await buildApp();
    try {
      const res = await app.inject({ method: 'GET', url: '/api/health' });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.status).toBe('ok');
      expect(body.database).toEqual({
        connected: true,
        restaurants: 120,
        dishes: 3000,
        openRestaurants: 111,
        closedRestaurants: 9,
      });
    } finally {
      await app.close();
    }
  });
});
