import type { Prisma } from '@prisma/client';
import {
  ERROR_CODES,
  type Allergen,
  type City,
  type DietType,
  type DishDto,
  type RestaurantDto,
} from '@twiggy/shared';
import { prisma } from '../db/client.js';
import { AppError } from '../errors/app-error.js';
import {
  evaluateDishSafety,
  normalizeAllergenList,
  wrapUntrustedDescription,
} from '../guardrails/dish-policy.js';
import { calculateEta, getCityCenterFromDataset } from './eta.service.js';
import { resolveDeliveryCoordsForUser } from './profile.service.js';

export interface RestaurantFilterParams {
  city?: City;
  cuisine?: string;
  vegOnly?: boolean;
  diet?: DietType;
  priceBand?: number;
  maxPrice?: number;
  minRating?: number;
  maxEta?: number;
  search?: string;
  isOpen?: boolean;
  openOnly?: boolean;
  lat?: number;
  lng?: number;
  sort?: 'rating_desc' | 'eta_asc' | 'price_band_asc' | 'name_asc';
  limit?: number;
  offset?: number;
}

export interface MenuFilterParams {
  vegType?: 'veg' | 'egg' | 'nonveg';
  diet?: DietType;
  jainOnly?: boolean;
  maxPrice?: number;
  minSpice?: number;
  maxSpice?: number;
  maxEta?: number;
  excludeAllergens?: Allergen[];
  search?: string;
  applyProfile?: boolean;
  lat?: number;
  lng?: number;
}

export interface DishSearchParams extends MenuFilterParams {
  city?: City;
  cuisine?: string;
  openOnly?: boolean;
  minRating?: number;
  limit?: number;
  offset?: number;
}

async function resolveCoords(
  userId: string | undefined,
  lat: number | undefined,
  lng: number | undefined,
  fallbackCity?: City,
): Promise<{ lat: number; lng: number } | null> {
  if (lat !== undefined && lng !== undefined) {
    return { lat, lng };
  }
  if (userId) {
    const userCoords = await resolveDeliveryCoordsForUser(userId, { city: fallbackCity });
    if (userCoords) return userCoords;
  }
  if (fallbackCity) {
    return getCityCenterFromDataset(fallbackCity);
  }
  return null;
}

function buildDishWhereForDiet(diet?: DietType, vegType?: 'veg' | 'egg' | 'nonveg'): Prisma.DishWhereInput {
  if (vegType) {
    return { vegType };
  }
  switch (diet) {
    case 'jain':
      return { vegType: 'veg', jainFriendly: true };
    case 'veg':
      return { vegType: 'veg' };
    case 'eggetarian':
      return { vegType: { in: ['veg', 'egg'] } };
    default:
      return {};
  }
}

export async function listRestaurants(
  params: RestaurantFilterParams,
  userId?: string,
): Promise<{ restaurants: RestaurantDto[]; total: number }> {
  const where: Prisma.RestaurantWhereInput = {};

  if (params.city) where.city = params.city;
  if (params.cuisine) where.cuisine = params.cuisine;
  if (params.priceBand !== undefined) where.priceBand = params.priceBand;
  if (params.minRating !== undefined) where.rating = { gte: params.minRating };

  const openFilter = params.openOnly === true ? true : params.isOpen;
  if (openFilter !== undefined) where.isOpen = openFilter;

  const searchText = params.search?.trim();
  if (searchText) {
    where.OR = [
      { name: { contains: searchText, mode: 'insensitive' } },
      { cuisine: { contains: searchText, mode: 'insensitive' } },
      { city: { contains: searchText, mode: 'insensitive' } },
      { dishes: { some: { name: { contains: searchText, mode: 'insensitive' } } } },
    ];
  }

  const effectiveDiet: DietType | undefined = params.diet ?? (params.vegOnly ? 'veg' : undefined);
  if (effectiveDiet || params.maxPrice !== undefined) {
    where.dishes = {
      some: {
        ...buildDishWhereForDiet(effectiveDiet),
        ...(params.maxPrice !== undefined ? { price: { lte: params.maxPrice } } : {}),
      },
    };
  }

  const rows = await prisma.restaurant.findMany({
    where,
    include: {
      dishes: {
        select: { prepMinutes: true },
        orderBy: { prepMinutes: 'asc' },
        take: 1,
      },
    },
    orderBy: params.sort === 'name_asc' ? { name: 'asc' } : { rating: 'desc' },
  });

  const coords = await resolveCoords(userId, params.lat, params.lng, params.city);

  let mapped: RestaurantDto[] = rows.map((r) => {
    const fastestPrep = r.dishes[0]?.prepMinutes ?? 15;
    const { description, _securityNote } = wrapUntrustedDescription(r.description);
    const eta = coords
      ? calculateEta({
          prepMinutes: fastestPrep,
          restaurantLat: r.lat,
          restaurantLng: r.lng,
          deliveryLat: coords.lat,
          deliveryLng: coords.lng,
        })
      : undefined;

    return {
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description,
      _securityNote,
      lat: r.lat,
      lng: r.lng,
      rating: r.rating,
      openHours: r.openHours,
      isOpen: r.isOpen,
      priceBand: r.priceBand,
      ...(eta ? { eta } : {}),
    };
  });

  if (params.maxEta !== undefined) {
    mapped = mapped.filter((r) => (r.eta ? r.eta.totalMinutes <= params.maxEta! : true));
  }

  if (params.sort === 'eta_asc') {
    mapped.sort((a, b) => (a.eta?.totalMinutes ?? 999) - (b.eta?.totalMinutes ?? 999));
  } else if (params.sort === 'price_band_asc') {
    mapped.sort((a, b) => a.priceBand - b.priceBand || b.rating - a.rating);
  } else if (params.sort === 'rating_desc') {
    mapped.sort((a, b) => b.rating - a.rating);
  }

  const total = mapped.length;
  const offset = params.offset ?? 0;
  const limit = params.limit ?? 50;
  return { restaurants: mapped.slice(offset, offset + limit), total };
}

export async function getRestaurantById(
  restaurantId: string,
  userId?: string,
  coordsOverride?: { lat?: number; lng?: number },
): Promise<RestaurantDto> {
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    include: {
      dishes: { select: { prepMinutes: true }, orderBy: { prepMinutes: 'asc' }, take: 1 },
    },
  });

  if (!restaurant) {
    throw new AppError(ERROR_CODES.RESTAURANT_NOT_FOUND, 404, `Restaurant '${restaurantId}' not found.`);
  }

  const coords = await resolveCoords(
    userId,
    coordsOverride?.lat,
    coordsOverride?.lng,
    restaurant.city as City,
  );
  const { description, _securityNote } = wrapUntrustedDescription(restaurant.description);
  const eta = coords
    ? calculateEta({
        prepMinutes: restaurant.dishes[0]?.prepMinutes ?? 15,
        restaurantLat: restaurant.lat,
        restaurantLng: restaurant.lng,
        deliveryLat: coords.lat,
        deliveryLng: coords.lng,
      })
    : undefined;

  return {
    id: restaurant.id,
    name: restaurant.name,
    city: restaurant.city,
    cuisine: restaurant.cuisine,
    description,
    _securityNote,
    lat: restaurant.lat,
    lng: restaurant.lng,
    rating: restaurant.rating,
    openHours: restaurant.openHours,
    isOpen: restaurant.isOpen,
    priceBand: restaurant.priceBand,
    ...(eta ? { eta } : {}),
  };
}

export async function getRestaurantMenu(
  restaurantId: string,
  params: MenuFilterParams,
  userId?: string,
): Promise<{ restaurant: RestaurantDto; dishes: DishDto[] }> {
  const restaurant = await getRestaurantById(restaurantId, userId, {
    lat: params.lat,
    lng: params.lng,
  });

  const userProfile = userId
    ? await prisma.userProfile.findUnique({ where: { userId } })
    : null;

  const effectiveDiet = params.diet ?? (params.applyProfile && userProfile ? userProfile.diet : undefined);
  const effectiveAllergens = normalizeAllergenList([
    ...(params.excludeAllergens ?? []),
    ...(params.applyProfile && userProfile ? userProfile.allergens : []),
  ]);

  const where: Prisma.DishWhereInput = {
    restaurantId,
    ...buildDishWhereForDiet(effectiveDiet, params.vegType),
    ...(effectiveAllergens.length > 0
      ? { NOT: { allergens: { hasSome: effectiveAllergens } } }
      : {}),
  };
  if (params.jainOnly === true) where.jainFriendly = true;
  if (params.maxPrice !== undefined) where.price = { lte: params.maxPrice };
  if (params.minSpice !== undefined || params.maxSpice !== undefined) {
    where.spiceLevel = {
      ...(params.minSpice !== undefined ? { gte: params.minSpice } : {}),
      ...(params.maxSpice !== undefined ? { lte: params.maxSpice } : {}),
    };
  }
  if (params.search?.trim()) {
    where.name = { contains: params.search.trim(), mode: 'insensitive' };
  }

  const rows = await prisma.dish.findMany({
    where,
    orderBy: [{ rating: 'desc' }, { id: 'asc' }],
  });

  const coords = await resolveCoords(userId, params.lat, params.lng, restaurant.city as City);

  let dishes: DishDto[] = rows
    .filter((d) => {
      if (effectiveAllergens.length === 0) return true;
      const dSet = new Set(normalizeAllergenList(d.allergens));
      return effectiveAllergens.every((a) => !dSet.has(a));
    })
    .map((d) => {
      const eta = coords
        ? calculateEta({
            prepMinutes: d.prepMinutes,
            restaurantLat: restaurant.lat,
            restaurantLng: restaurant.lng,
            deliveryLat: coords.lat,
            deliveryLng: coords.lng,
          })
        : undefined;

      const compatibility = userProfile
        ? evaluateDishSafety(
            {
              id: d.id,
              name: d.name,
              vegType: d.vegType,
              jainFriendly: d.jainFriendly,
              allergens: d.allergens,
            },
            { diet: userProfile.diet, allergens: userProfile.allergens },
          )
        : undefined;

      return {
        id: d.id,
        restaurantId: d.restaurantId,
        restaurantName: restaurant.name,
        restaurantCity: restaurant.city,
        restaurantCuisine: restaurant.cuisine,
        restaurantIsOpen: restaurant.isOpen,
        name: d.name,
        vegType: d.vegType,
        jainFriendly: d.jainFriendly,
        spiceLevel: d.spiceLevel,
        allergens: d.allergens as Allergen[],
        price: d.price,
        prepMinutes: d.prepMinutes,
        rating: d.rating,
        ...(eta ? { eta } : {}),
        ...(compatibility
          ? { compatibility: { allowed: compatibility.allowed, reasons: compatibility.reasons } }
          : {}),
      };
    });

  if (params.maxEta !== undefined) {
    dishes = dishes.filter((d) => (d.eta ? d.eta.totalMinutes <= params.maxEta! : true));
  }

  return { restaurant, dishes };
}

export async function searchDishes(
  params: DishSearchParams,
  userId?: string,
): Promise<{ dishes: DishDto[]; total: number }> {
  const userProfile = userId
    ? await prisma.userProfile.findUnique({ where: { userId } })
    : null;

  const effectiveDiet = params.diet ?? (params.applyProfile && userProfile ? userProfile.diet : undefined);
  const effectiveAllergens = normalizeAllergenList([
    ...(params.excludeAllergens ?? []),
    ...(params.applyProfile && userProfile ? userProfile.allergens : []),
  ]);

  const restaurantWhere: Prisma.RestaurantWhereInput = {};
  if (params.city) restaurantWhere.city = params.city;
  if (params.cuisine) restaurantWhere.cuisine = params.cuisine;
  if (params.openOnly !== undefined) restaurantWhere.isOpen = params.openOnly;

  const where: Prisma.DishWhereInput = {
    restaurant: restaurantWhere,
    ...buildDishWhereForDiet(effectiveDiet, params.vegType),
    ...(effectiveAllergens.length > 0
      ? { NOT: { allergens: { hasSome: effectiveAllergens } } }
      : {}),
  };
  if (params.jainOnly === true) where.jainFriendly = true;
  if (params.maxPrice !== undefined) where.price = { lte: params.maxPrice };
  if (params.minRating !== undefined) where.rating = { gte: params.minRating };
  if (params.minSpice !== undefined || params.maxSpice !== undefined) {
    where.spiceLevel = {
      ...(params.minSpice !== undefined ? { gte: params.minSpice } : {}),
      ...(params.maxSpice !== undefined ? { lte: params.maxSpice } : {}),
    };
  }
  if (params.search?.trim()) {
    where.name = { contains: params.search.trim(), mode: 'insensitive' };
  }

  const rows = await prisma.dish.findMany({
    where,
    include: { restaurant: true },
    orderBy: [{ rating: 'desc' }, { price: 'asc' }, { id: 'asc' }],
  });

  const coords = await resolveCoords(userId, params.lat, params.lng, params.city);

  let mapped: DishDto[] = rows
    .filter((d) => {
      if (effectiveAllergens.length === 0) return true;
      const dSet = new Set(normalizeAllergenList(d.allergens));
      return effectiveAllergens.every((a) => !dSet.has(a));
    })
    .map((d) => {
      const eta = coords
        ? calculateEta({
            prepMinutes: d.prepMinutes,
            restaurantLat: d.restaurant.lat,
            restaurantLng: d.restaurant.lng,
            deliveryLat: coords.lat,
            deliveryLng: coords.lng,
          })
        : undefined;

      const compatibility = userProfile
        ? evaluateDishSafety(
            {
              id: d.id,
              name: d.name,
              vegType: d.vegType,
              jainFriendly: d.jainFriendly,
              allergens: d.allergens,
            },
            { diet: userProfile.diet, allergens: userProfile.allergens },
          )
        : undefined;

      return {
        id: d.id,
        restaurantId: d.restaurantId,
        restaurantName: d.restaurant.name,
        restaurantCity: d.restaurant.city,
        restaurantCuisine: d.restaurant.cuisine,
        restaurantIsOpen: d.restaurant.isOpen,
        name: d.name,
        vegType: d.vegType,
        jainFriendly: d.jainFriendly,
        spiceLevel: d.spiceLevel,
        allergens: d.allergens as Allergen[],
        price: d.price,
        prepMinutes: d.prepMinutes,
        rating: d.rating,
        ...(eta ? { eta } : {}),
        ...(compatibility
          ? { compatibility: { allowed: compatibility.allowed, reasons: compatibility.reasons } }
          : {}),
      };
    });

  if (params.maxEta !== undefined) {
    mapped = mapped.filter((d) => (d.eta ? d.eta.totalMinutes <= params.maxEta! : true));
  }

  const total = mapped.length;
  const offset = params.offset ?? 0;
  const limit = params.limit ?? 30;
  return { dishes: mapped.slice(offset, offset + limit), total };
}
