import type { FastifyInstance } from 'fastify';
import {
  dishSearchQuerySchema,
  menuQuerySchema,
  restaurantIdSchema,
  restaurantQuerySchema,
} from '@twiggy/shared';
import { optionalAuth } from '../auth/middleware.js';
import {
  getRestaurantById,
  getRestaurantMenu,
  listRestaurants,
  searchDishes,
} from '../services/catalog.service.js';

export async function catalogRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/restaurants', { preHandler: optionalAuth }, async (request, reply) => {
    const query = restaurantQuerySchema.parse(request.query);
    const result = await listRestaurants(
      {
        city: query.city,
        cuisine: query.cuisine,
        vegOnly: query.vegOnly,
        diet: query.diet,
        priceBand: query.priceBand,
        maxPrice: query.maxPrice,
        minRating: query.minRating,
        maxEta: query.maxEta,
        search: query.search ?? query.q,
        isOpen: query.isOpen,
        openOnly: query.openOnly,
        lat: query.lat,
        lng: query.lng,
        sort: query.sort,
        limit: query.limit,
        offset: query.offset,
      },
      request.auth?.userId,
    );
    return reply.status(200).send(result);
  });

  app.get('/api/restaurants/:id', { preHandler: optionalAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const restaurantId = restaurantIdSchema.parse(id);
    const q = request.query as { lat?: string; lng?: string };
    const lat = q.lat !== undefined ? Number(q.lat) : undefined;
    const lng = q.lng !== undefined ? Number(q.lng) : undefined;
    const restaurant = await getRestaurantById(restaurantId, request.auth?.userId, {
      lat: Number.isFinite(lat) ? lat : undefined,
      lng: Number.isFinite(lng) ? lng : undefined,
    });
    return reply.status(200).send({ restaurant });
  });

  app.get('/api/restaurants/:id/menu', { preHandler: optionalAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const restaurantId = restaurantIdSchema.parse(id);
    const query = menuQuerySchema.parse(request.query);
    const result = await getRestaurantMenu(
      restaurantId,
      {
        vegType: query.vegType,
        diet: query.diet,
        jainOnly: query.jainOnly,
        maxPrice: query.maxPrice,
        minSpice: query.minSpice,
        maxSpice: query.maxSpice,
        maxEta: query.maxEta,
        excludeAllergens: query.excludeAllergens,
        search: query.search ?? query.q,
        applyProfile: query.applyProfile,
        lat: query.lat,
        lng: query.lng,
      },
      request.auth?.userId,
    );
    return reply.status(200).send(result);
  });

  app.get('/api/dishes/search', { preHandler: optionalAuth }, async (request, reply) => {
    const query = dishSearchQuerySchema.parse(request.query);
    const result = await searchDishes(
      {
        city: query.city,
        cuisine: query.cuisine,
        openOnly: query.openOnly,
        minRating: query.minRating,
        vegType: query.vegType,
        diet: query.diet,
        jainOnly: query.jainOnly,
        maxPrice: query.maxPrice,
        minSpice: query.minSpice,
        maxSpice: query.maxSpice,
        maxEta: query.maxEta,
        excludeAllergens: query.excludeAllergens,
        search: query.search ?? query.q,
        applyProfile: query.applyProfile,
        lat: query.lat,
        lng: query.lng,
        limit: query.limit,
        offset: query.offset,
      },
      request.auth?.userId,
    );
    return reply.status(200).send(result);
  });
}
