import type { FastifyInstance } from 'fastify';
import {
  createAddressSchema,
  updateAddressSchema,
  updateProfileSchema,
  uuidSchema,
} from '@twiggy/shared';
import { requireAuth } from '../auth/middleware.js';
import {
  createUserAddress,
  deleteUserAddress,
  getUserProfile,
  listUserAddresses,
  updateUserAddress,
  updateUserProfile,
} from '../services/profile.service.js';

export async function profileRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/profile', { preHandler: requireAuth }, async (request, reply) => {
    const profile = await getUserProfile(request.auth!.userId);
    return reply.status(200).send({ profile });
  });

  app.patch('/api/profile', { preHandler: requireAuth }, async (request, reply) => {
    const input = updateProfileSchema.parse(request.body);
    const profile = await updateUserProfile(request.auth!.userId, input);
    return reply.status(200).send({ profile });
  });

  app.get('/api/addresses', { preHandler: requireAuth }, async (request, reply) => {
    const addresses = await listUserAddresses(request.auth!.userId);
    return reply.status(200).send({ addresses });
  });

  app.post('/api/addresses', { preHandler: requireAuth }, async (request, reply) => {
    const input = createAddressSchema.parse(request.body);
    const address = await createUserAddress(request.auth!.userId, input);
    return reply.status(201).send({ address });
  });

  app.patch('/api/addresses/:id', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const addressId = uuidSchema.parse(id);
    const input = updateAddressSchema.parse(request.body);
    const address = await updateUserAddress(request.auth!.userId, addressId, input);
    return reply.status(200).send({ address });
  });

  app.delete('/api/addresses/:id', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const addressId = uuidSchema.parse(id);
    await deleteUserAddress(request.auth!.userId, addressId);
    return reply.status(200).send({ ok: true });
  });
}
