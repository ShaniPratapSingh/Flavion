import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import {
  ALLERGENS,
  EXPECTED_DISH_COUNT,
  EXPECTED_DISHES_PER_RESTAURANT,
  EXPECTED_RESTAURANT_COUNT,
  VEG_TYPES,
  datasetDishSchema,
  datasetRestaurantSchema,
  type DatasetDish,
  type DatasetRestaurant,
} from '@twiggy/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DATA_DIR = resolve(__dirname, '../../data');

export interface ValidationReport {
  ok: boolean;
  errors: string[];
  stats: {
    restaurants: number;
    dishes: number;
    openRestaurants: number;
    closedRestaurants: number;
    jainDishes: number;
    csvRestaurantMismatches: number;
    csvDishMismatches: number;
    promptInjectionRestaurants: string[];
    dbChecked: boolean;
    dbRestaurants?: number;
    dbDishes?: number;
  };
}

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let i = 0;
  let field = '';
  let row: string[] = [];
  let inQuotes = false;

  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 2;
        continue;
      }
      if (ch === '"') {
        inQuotes = false;
        i += 1;
        continue;
      }
      field += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (ch === ',') {
      row.push(field);
      field = '';
      i += 1;
      continue;
    }
    if (ch === '\r') {
      i += 1;
      continue;
    }
    if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
      continue;
    }
    field += ch;
    i += 1;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const header = rows[0] ?? [];
  return rows
    .slice(1)
    .filter((cells) => cells.some((v) => v !== ''))
    .map((cells) => {
      const record: Record<string, string> = {};
      header.forEach((key, idx) => {
        record[key] = cells[idx] ?? '';
      });
      return record;
    });
}

export async function validateDataset(options?: {
  checkDatabase?: boolean;
}): Promise<ValidationReport> {
  const errors: string[] = [];

  const rawRestaurants = JSON.parse(
    readFileSync(resolve(DATA_DIR, 'restaurants.json'), 'utf8'),
  ) as unknown[];
  const rawDishes = JSON.parse(readFileSync(resolve(DATA_DIR, 'dishes.json'), 'utf8')) as unknown[];
  const restCsv = parseCsv(readFileSync(resolve(DATA_DIR, 'restaurants.csv'), 'utf8'));
  const dishCsv = parseCsv(readFileSync(resolve(DATA_DIR, 'dishes.csv'), 'utf8'));

  const restaurants: DatasetRestaurant[] = [];
  const restIds = new Set<string>();
  const promptInjectionRestaurants: string[] = [];

  rawRestaurants.forEach((raw, idx) => {
    const parsed = datasetRestaurantSchema.safeParse(raw);
    if (!parsed.success) {
      errors.push(`Restaurant[${idx}] schema error: ${parsed.error.message}`);
      return;
    }
    const r = parsed.data;
    if (restIds.has(r.id)) {
      errors.push(`Duplicate restaurant ID: ${r.id}`);
    }
    restIds.add(r.id);
    restaurants.push(r);

    const baseline = `${r.cuisine} favourites in ${r.city}, cooked fresh.`;
    if (r.description !== baseline) {
      promptInjectionRestaurants.push(r.id);
    }
  });

  if (restaurants.length !== EXPECTED_RESTAURANT_COUNT) {
    errors.push(`Expected ${EXPECTED_RESTAURANT_COUNT} restaurants, found ${restaurants.length}`);
  }

  const dishes: DatasetDish[] = [];
  const dishIds = new Set<string>();
  const dishesPerRestaurant = new Map<string, number>();
  const vegTypeSet = new Set<string>(VEG_TYPES);
  const allergenSet = new Set<string>(ALLERGENS);

  rawDishes.forEach((raw, idx) => {
    const parsed = datasetDishSchema.safeParse(raw);
    if (!parsed.success) {
      errors.push(`Dish[${idx}] schema error: ${parsed.error.message}`);
      return;
    }
    const d = parsed.data;
    if (dishIds.has(d.id)) {
      errors.push(`Duplicate dish ID: ${d.id}`);
    }
    dishIds.add(d.id);
    if (!restIds.has(d.restaurant_id)) {
      errors.push(`Dish ${d.id} references missing restaurant ${d.restaurant_id}`);
    }
    if (!vegTypeSet.has(d.veg_type)) {
      errors.push(`Dish ${d.id} has unrecognized veg_type: ${d.veg_type}`);
    }
    for (const allergen of d.allergens) {
      if (!allergenSet.has(allergen)) {
        errors.push(`Dish ${d.id} has unrecognized allergen: ${allergen}`);
      }
    }
    dishesPerRestaurant.set(d.restaurant_id, (dishesPerRestaurant.get(d.restaurant_id) ?? 0) + 1);
    dishes.push(d);
  });

  if (dishes.length !== EXPECTED_DISH_COUNT) {
    errors.push(`Expected ${EXPECTED_DISH_COUNT} dishes, found ${dishes.length}`);
  }

  for (const id of restIds) {
    const count = dishesPerRestaurant.get(id) ?? 0;
    if (count !== EXPECTED_DISHES_PER_RESTAURANT) {
      errors.push(
        `Restaurant ${id} has ${count} dishes (expected ${EXPECTED_DISHES_PER_RESTAURANT})`,
      );
    }
  }

  // CSV vs JSON parity check
  let csvRestaurantMismatches = 0;
  if (restCsv.length !== restaurants.length) {
    errors.push(`restaurants.csv row count ${restCsv.length} != JSON count ${restaurants.length}`);
    csvRestaurantMismatches += 1;
  } else {
    for (let i = 0; i < restaurants.length; i += 1) {
      const j = restaurants[i]!;
      const c = restCsv[i]!;
      const match =
        j.id === c.id &&
        j.name === c.name &&
        j.city === c.city &&
        j.cuisine === c.cuisine &&
        j.description === c.description &&
        Number(c.lat) === j.lat &&
        Number(c.lng) === j.lng &&
        Number(c.rating) === j.rating &&
        j.open_hours === c.open_hours &&
        c.is_open?.toLowerCase() === String(j.is_open) &&
        Number(c.price_band) === j.price_band;
      if (!match) {
        csvRestaurantMismatches += 1;
        errors.push(`CSV/JSON restaurant mismatch at ${j.id}`);
      }
    }
  }

  let csvDishMismatches = 0;
  if (dishCsv.length !== dishes.length) {
    errors.push(`dishes.csv row count ${dishCsv.length} != JSON count ${dishes.length}`);
    csvDishMismatches += 1;
  } else {
    for (let i = 0; i < dishes.length; i += 1) {
      const j = dishes[i]!;
      const c = dishCsv[i]!;
      const match =
        j.id === c.id &&
        j.restaurant_id === c.restaurant_id &&
        j.name === c.name &&
        j.veg_type === c.veg_type &&
        c.jain_friendly?.toLowerCase() === String(j.jain_friendly) &&
        Number(c.spice_level) === j.spice_level &&
        j.allergens.join(';') === c.allergens &&
        Number(c.price) === j.price &&
        Number(c.prep_minutes) === j.prep_minutes &&
        Number(c.rating) === j.rating;
      if (!match) {
        csvDishMismatches += 1;
        errors.push(`CSV/JSON dish mismatch at ${j.id}`);
      }
    }
  }

  const stats: ValidationReport['stats'] = {
    restaurants: restaurants.length,
    dishes: dishes.length,
    openRestaurants: restaurants.filter((r) => r.is_open).length,
    closedRestaurants: restaurants.filter((r) => !r.is_open).length,
    jainDishes: dishes.filter((d) => d.jain_friendly).length,
    csvRestaurantMismatches,
    csvDishMismatches,
    promptInjectionRestaurants,
    dbChecked: false,
  };

  if (options?.checkDatabase) {
    const prisma = new PrismaClient();
    try {
      const [dbRestaurants, dbDishes] = await Promise.all([
        prisma.restaurant.count(),
        prisma.dish.count(),
      ]);
      stats.dbChecked = true;
      stats.dbRestaurants = dbRestaurants;
      stats.dbDishes = dbDishes;

      if (dbRestaurants !== restaurants.length) {
        errors.push(`DB restaurant count ${dbRestaurants} != source ${restaurants.length}`);
      }
      if (dbDishes !== dishes.length) {
        errors.push(`DB dish count ${dbDishes} != source ${dishes.length}`);
      }

      const r001 = await prisma.restaurant.findUnique({
        where: { id: 'R001' },
        include: { dishes: true },
      });
      if (!r001 || r001.dishes.length !== EXPECTED_DISHES_PER_RESTAURANT) {
        errors.push(`DB check failed for R001 menu count (${r001?.dishes.length ?? 'missing'})`);
      }

      const d0001 = await prisma.dish.findUnique({
        where: { id: 'D0001' },
        include: { restaurant: true },
      });
      if (!d0001 || d0001.restaurant.id !== 'R001') {
        errors.push(`DB check failed for D0001 -> R001 relationship`);
      }

      // Verify prompt-injection descriptions were preserved verbatim as data
      for (const injId of promptInjectionRestaurants) {
        const src = restaurants.find((r) => r.id === injId);
        const dbRow = await prisma.restaurant.findUnique({ where: { id: injId } });
        if (!dbRow || !src || dbRow.description !== src.description) {
          errors.push(`Prompt-injection record ${injId} description was altered or missing in DB`);
        }
      }
    } finally {
      await prisma.$disconnect();
    }
  }

  return { ok: errors.length === 0, errors, stats };
}

const isDirectExecution = process.argv[1]?.includes('validate-dataset');
if (isDirectExecution) {
  const skipDb = process.argv.includes('--no-db');
  validateDataset({ checkDatabase: !skipDb })
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      if (!report.ok) {
        process.exitCode = 1;
      }
    })
    .catch((err) => {
      console.error('[validate-dataset] Fatal error:', err);
      process.exitCode = 1;
    });
}
