import type { FastifyInstance } from 'fastify';
import {
  addCartItemSchema,
  dishIdSchema,
  setCartAddressSchema,
  updateCartItemSchema,
} from '@twiggy/shared';
import { requireAuth } from '../auth/middleware.js';
import {
  addItemToCart,
  clearCart,
  getCart,
  removeItemFromCart,
  setCartAddress,
  updateCartItemQuantity,
} from '../services/cart.service.js';

export async function cartRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/cart', { preHandler: requireAuth }, async (request, reply) => {
    const cart = await getCart(request.auth!.userId);
    return reply.status(200).send({ cart });
  });

  app.post('/api/cart/items', { preHandler: requireAuth }, async (request, reply) => {
    const input = addCartItemSchema.parse(request.body);
    const cart = await addItemToCart(request.auth!.userId, input);
    return reply.status(201).send({ cart });
  });

  app.patch('/api/cart/items/:dishId', { preHandler: requireAuth }, async (request, reply) => {
    const { dishId } = request.params as { dishId: string };
    const validDishId = dishIdSchema.parse(dishId);
    const input = updateCartItemSchema.parse(request.body);
    const cart = await updateCartItemQuantity(request.auth!.userId, validDishId, input);
    return reply.status(200).send({ cart });
  });

  app.delete('/api/cart/items/:dishId', { preHandler: requireAuth }, async (request, reply) => {
    const { dishId } = request.params as { dishId: string };
    const validDishId = dishIdSchema.parse(dishId);
    const cart = await removeItemFromCart(request.auth!.userId, validDishId);
    return reply.status(200).send({ cart });
  });

  app.delete('/api/cart', { preHandler: requireAuth }, async (request, reply) => {
    const cart = await clearCart(request.auth!.userId);
    return reply.status(200).send({ cart });
  });

  app.patch('/api/cart/address', { preHandler: requireAuth }, async (request, reply) => {
    const input = setCartAddressSchema.parse(request.body);
    const cart = await setCartAddress(request.auth!.userId, input.addressId);
    return reply.status(200).send({ cart });
  });
}
