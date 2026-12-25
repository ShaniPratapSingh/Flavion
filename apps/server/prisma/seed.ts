import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scryptSync, randomBytes } from 'node:crypto';
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import {
  CITY_CENTROIDS,
  datasetDishSchema,
  datasetRestaurantSchema,
  type DatasetDish,
  type DatasetRestaurant,
} from '@twiggy/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataCandidates = [resolve(__dirname, '../data'), resolve(__dirname, '../../data')];
const DATA_DIR =
  dataCandidates.find((dir) => existsSync(resolve(dir, 'restaurants.json'))) ?? dataCandidates[0]!;

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function loadCanonicalDataset(): {
  restaurants: DatasetRestaurant[];
  dishes: DatasetDish[];
} {
  const rawRestaurants = JSON.parse(
    readFileSync(resolve(DATA_DIR, 'restaurants.json'), 'utf8'),
  ) as unknown[];
  const rawDishes = JSON.parse(readFileSync(resolve(DATA_DIR, 'dishes.json'), 'utf8')) as unknown[];

  const restaurants = rawRestaurants.map((item, idx) => {
    const parsed = datasetRestaurantSchema.safeParse(item);
    if (!parsed.success) {
      throw new Error(`Invalid restaurant at index ${idx}: ${parsed.error.message}`);
    }
    return parsed.data;
  });

  const dishes = rawDishes.map((item, idx) => {
    const parsed = datasetDishSchema.safeParse(item);
    if (!parsed.success) {
      throw new Error(`Invalid dish at index ${idx}: ${parsed.error.message}`);
    }
    return parsed.data;
  });

  // Fail fast on duplicates or orphaned dishes before touching DB
  const restaurantIds = new Set<string>();
  for (const r of restaurants) {
    if (restaurantIds.has(r.id)) {
      throw new Error(`Duplicate restaurant id in source dataset: ${r.id}`);
    }
    restaurantIds.add(r.id);
  }

  const dishIds = new Set<string>();
  for (const d of dishes) {
    if (dishIds.has(d.id)) {
      throw new Error(`Duplicate dish id in source dataset: ${d.id}`);
    }
    if (!restaurantIds.has(d.restaurant_id)) {
      throw new Error(`Orphan dish ${d.id} references unknown restaurant ${d.restaurant_id}`);
    }
    dishIds.add(d.id);
  }

  return { restaurants, dishes };
}

async function seedDemoUser(): Promise<void> {
  const demoEmail = 'demo@twiggy.local';
  const existing = await prisma.user.findUnique({ where: { email: demoEmail } });
  const user =
    existing ??
    (await prisma.user.create({
      data: {
        email: demoEmail,
        name: 'Aarav Demo',
        passwordHash: hashPassword('TwiggyDemo!2026'),
        role: 'USER',
        profile: {
          create: {
            diet: 'veg',
            allergens: ['peanut'],
            defaultCity: 'Bengaluru',
            spicePreference: 4,
            defaultBudget: 350,
          },
        },
        addresses: {
          create: {
            label: 'Home',
            line1: '42 Indiranagar 100 Feet Road',
            line2: 'Near Metro Station',
            city: 'Bengaluru',
            pincode: '560038',
            lat: CITY_CENTROIDS.Bengaluru.lat,
            lng: CITY_CENTROIDS.Bengaluru.lng,
            isDefault: true,
          },
        },
      },
    }));

  await prisma.cart.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id, currency: 'INR' },
  });
}

async function main(): Promise<void> {
  const start = Date.now();
  const { restaurants, dishes } = loadCanonicalDataset();

  console.log(
    `[seed] Loaded ${restaurants.length} restaurants and ${dishes.length} dishes from ${DATA_DIR}`,
  );

  // Idempotent upsert for restaurants (preserving R001–R120 and verbatim descriptions)
  for (const r of restaurants) {
    await prisma.restaurant.upsert({
      where: { id: r.id },
      update: {
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: r.description, // Preserved verbatim; treated as untrusted data at runtime
        lat: r.lat,
        lng: r.lng,
        rating: r.rating,
        openHours: r.open_hours,
        isOpen: r.is_open,
        priceBand: r.price_band,
      },
      create: {
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: r.description,
        lat: r.lat,
        lng: r.lng,
        rating: r.rating,
        openHours: r.open_hours,
        isOpen: r.is_open,
        priceBand: r.price_band,
      },
    });
  }

  // Batch idempotent upserts for dishes (preserving D0001–D3000)
  const batchSize = 250;
  for (let i = 0; i < dishes.length; i += batchSize) {
    const batch = dishes.slice(i, i + batchSize);
    await prisma.$transaction(
      batch.map((d) =>
        prisma.dish.upsert({
          where: { id: d.id },
          update: {
            restaurantId: d.restaurant_id,
            name: d.name,
            vegType: d.veg_type,
            jainFriendly: d.jain_friendly,
            spiceLevel: d.spice_level,
            allergens: d.allergens,
            price: d.price,
            prepMinutes: d.prep_minutes,
            rating: d.rating,
          },
          create: {
            id: d.id,
            restaurantId: d.restaurant_id,
            name: d.name,
            vegType: d.veg_type,
            jainFriendly: d.jain_friendly,
            spiceLevel: d.spice_level,
            allergens: d.allergens,
            price: d.price,
            prepMinutes: d.prep_minutes,
            rating: d.rating,
          },
        }),
      ),
    );
  }

  await seedDemoUser();

  const [restaurantCount, dishCount, openCount, closedCount, jainCount] = await Promise.all([
    prisma.restaurant.count(),
    prisma.dish.count(),
    prisma.restaurant.count({ where: { isOpen: true } }),
    prisma.restaurant.count({ where: { isOpen: false } }),
    prisma.dish.count({ where: { jainFriendly: true } }),
  ]);

  console.log(
    `[seed] Complete in ${Date.now() - start}ms — restaurants=${restaurantCount} (open=${openCount}, closed=${closedCount}), dishes=${dishCount} (jain=${jainCount})`,
  );
}

main()
  .catch((err) => {
    console.error('[seed] Failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
