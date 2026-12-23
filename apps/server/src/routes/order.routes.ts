import type { FastifyInstance } from 'fastify';
import {
  acknowledgeHighValueSchema,
  cancelOrderSchema,
  listOrdersQuerySchema,
  placeOrderSchema,
  previewOrderSchema,
  uuidSchema,
} from '@twiggy/shared';
import { requireAuth } from '../auth/middleware.js';
import { advanceOrderStatus } from '../services/order-simulator.service.js';
import {
  acknowledgeHighValueOrder,
  cancelOrder,
  getOrderById,
  listOrders,
  placeOrder,
  previewOrder,
} from '../services/order.service.js';

export async function orderRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/orders/preview', { preHandler: requireAuth }, async (request, reply) => {
    const input = previewOrderSchema.parse(request.body ?? {});
    const preview = await previewOrder(request.auth!.userId, input);
    return reply.status(200).send({ preview });
  });

  app.post(
    '/api/orders/acknowledge-high-value',
    { preHandler: requireAuth },
    async (request, reply) => {
      const input = acknowledgeHighValueSchema.parse(request.body);
      const result = await acknowledgeHighValueOrder(request.auth!.userId, input.confirmationId);
      return reply.status(200).send(result);
    },
  );

  app.post('/api/orders', { preHandler: requireAuth }, async (request, reply) => {
    const input = placeOrderSchema.parse(request.body ?? {});
    const order = await placeOrder(request.auth!.userId, input);
    return reply.status(201).send({ order });
  });

  app.get('/api/orders', { preHandler: requireAuth }, async (request, reply) => {
    const query = listOrdersQuerySchema.parse(request.query);
    const orders = await listOrders(request.auth!.userId, query);
    return reply.status(200).send({ orders });
  });

  app.get('/api/orders/:id', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const orderId = uuidSchema.parse(id);
    const order = await getOrderById(request.auth!.userId, orderId);
    return reply.status(200).send({ order });
  });

  app.post('/api/orders/:id/cancel', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const orderId = uuidSchema.parse(id);
    const input = cancelOrderSchema.parse(request.body ?? {});
    const order = await cancelOrder(request.auth!.userId, orderId, input.reason);
    return reply.status(200).send({ order });
  });

  app.post('/api/orders/:id/advance', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const orderId = uuidSchema.parse(id);
    await advanceOrderStatus(orderId, request.auth!.userId);
    const order = await getOrderById(request.auth!.userId, orderId);
    return reply.status(200).send({ order });
  });
}
