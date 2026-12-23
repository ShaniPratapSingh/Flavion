import { randomBytes } from 'node:crypto';
import {
  ERROR_CODES,
  ORDER_PROGRESSION_SEQUENCE,
  canCancelOrderStatus,
  canTransitionOrderStatus,
  type OrderStatus,
} from '@twiggy/shared';
import { getEnv } from '../config/env.js';
import { prisma } from '../db/client.js';
import { AppError } from '../errors/app-error.js';

const STATUS_MESSAGES: Record<OrderStatus, string> = {
  PLACED: 'Order placed and sent to the restaurant.',
  ACCEPTED: 'Restaurant accepted your order.',
  PREPARING: 'Kitchen is preparing your meal.',
  OUT_FOR_DELIVERY: 'Delivery partner picked up your order.',
  DELIVERED: 'Order delivered. Enjoy your meal!',
  CANCELLED: 'Order cancelled.',
};

const activeTimers = new Map<string, NodeJS.Timeout>();

export async function transitionOrderStatus(
  orderId: string,
  targetStatus: OrderStatus,
  options?: {
    actor?: 'SYSTEM' | 'USER' | 'SIMULATOR';
    message?: string;
    userId?: string;
  },
) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: {
        id: orderId,
        ...(options?.userId ? { userId: options.userId } : {}),
      },
    });

    if (!order) {
      throw new AppError(ERROR_CODES.ORDER_NOT_FOUND, 404, 'Order not found.');
    }

    if (!canTransitionOrderStatus(order.status, targetStatus)) {
      throw new AppError(
        ERROR_CODES.INVALID_ORDER_TRANSITION,
        409,
        `Cannot transition order from '${order.status}' to '${targetStatus}'.`,
        { currentStatus: order.status, targetStatus },
      );
    }

    const updated = await tx.order.update({
      where: { id: order.id },
      data: {
        status: targetStatus,
        ...(targetStatus === 'CANCELLED' ? { cancelledAt: new Date() } : {}),
      },
    });

    await tx.orderStatusEvent.create({
      data: {
        orderId: order.id,
        status: targetStatus,
        actor: options?.actor ?? 'SIMULATOR',
        message: options?.message ?? STATUS_MESSAGES[targetStatus],
      },
    });

    return updated;
  });
}

/**
 * Deterministic single-step advancement along:
 *   PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
 */
export async function advanceOrderStatus(orderId: string, userId?: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, ...(userId ? { userId } : {}) },
  });
  if (!order) {
    throw new AppError(ERROR_CODES.ORDER_NOT_FOUND, 404, 'Order not found.');
  }
  const currentIdx = ORDER_PROGRESSION_SEQUENCE.indexOf(
    order.status as (typeof ORDER_PROGRESSION_SEQUENCE)[number],
  );
  if (currentIdx === -1 || currentIdx >= ORDER_PROGRESSION_SEQUENCE.length - 1) {
    throw new AppError(
      ERROR_CODES.INVALID_ORDER_TRANSITION,
      409,
      `Order in status '${order.status}' cannot advance further.`,
      { currentStatus: order.status },
    );
  }
  const nextStatus = ORDER_PROGRESSION_SEQUENCE[currentIdx + 1]!;
  return transitionOrderStatus(order.id, nextStatus, {
    actor: 'SIMULATOR',
    userId,
  });
}

export function stopOrderSimulation(orderId: string): void {
  const timer = activeTimers.get(orderId);
  if (timer) {
    clearTimeout(timer);
    activeTimers.delete(orderId);
  }
}

export function scheduleOrderSimulation(orderId: string): void {
  const env = getEnv();
  if (!env.ORDER_SIMULATOR_ENABLED || env.NODE_ENV === 'test') {
    return;
  }
  stopOrderSimulation(orderId);

  const step = async () => {
    try {
      const order = await prisma.order.findUnique({ where: { id: orderId } });
      if (!order || order.status === 'DELIVERED' || order.status === 'CANCELLED') {
        stopOrderSimulation(orderId);
        return;
      }
      const next = await advanceOrderStatus(orderId);
      if (next.status !== 'DELIVERED') {
        const handle = setTimeout(() => void step(), env.ORDER_SIMULATOR_STEP_MS);
        handle.unref?.();
        activeTimers.set(orderId, handle);
      } else {
        stopOrderSimulation(orderId);
      }
    } catch {
      stopOrderSimulation(orderId);
    }
  };

  const handle = setTimeout(() => void step(), env.ORDER_SIMULATOR_STEP_MS);
  handle.unref?.();
  activeTimers.set(orderId, handle);
}

export function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `TWG-${year}-${suffix}`;
}

export { canCancelOrderStatus, canTransitionOrderStatus };
