import { createHash, randomBytes } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import {
  ERROR_CODES,
  canCancelOrderStatus,
  computeOrderPricing,
  evaluateDishPolicy,
  isRestaurantAvailable,
  type Allergen,
  type City,
  type OrderDto,
  type OrderPreviewDto,
  type OrderStatus,
} from '@twiggy/shared';
import { getEnv } from '../config/env.js';
import { prisma } from '../db/client.js';
import { AppError } from '../errors/app-error.js';
import { getServerPricingConfig } from './cart.service.js';
import { calculateEta, getCityCenterFromDataset } from './eta.service.js';
import {
  generateOrderNumber,
  scheduleOrderSimulation,
  stopOrderSimulation,
} from './order-simulator.service.js';

interface AddressSnapshot {
  id: string;
  label: string;
  line1: string;
  line2: string | null;
  city: string;
  pincode: string | null;
  lat: number;
  lng: number;
}

function hashConfirmationToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

function generateConfirmationToken(): string {
  return `cnf_${randomBytes(24).toString('hex')}`;
}

function computeCartSnapshotHash(payload: {
  userId: string;
  cartId: string;
  cartVersion: number;
  restaurantId: string;
  addressId: string;
  addressLine1: string;
  addressCity: string;
  addressLat: number;
  addressLng: number;
  items: Array<{ dishId: string; quantity: number; unitPrice: number }>;
  subtotal: number;
  deliveryFee: number;
  platformFee: number;
  tax: number;
  total: number;
}): string {
  const canonical = {
    ...payload,
    items: [...payload.items].sort((a, b) => a.dishId.localeCompare(b.dishId)),
  };
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

function mapOrderDto(order: {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  restaurant: { id: string; name: string; city: string; cuisine: string };
  deliveryAddressSnapshot: Prisma.JsonValue;
  items: Array<{
    id: string;
    dishId: string;
    dishNameSnapshot: string;
    vegTypeSnapshot: 'veg' | 'egg' | 'nonveg';
    allergensSnapshot: string[];
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  subtotal: number;
  deliveryFee: number;
  platformFee: number;
  tax: number;
  total: number;
  etaMinutes: number;
  highValueApproved: boolean;
  cancelledAt: Date | null;
  cancelReason: string | null;
  placedAt: Date;
  updatedAt: Date;
  statusEvents: Array<{
    id: string;
    status: OrderStatus;
    message: string;
    actor: 'SYSTEM' | 'USER' | 'SIMULATOR';
    createdAt: Date;
  }>;
}): OrderDto {
  const snap = order.deliveryAddressSnapshot as unknown as AddressSnapshot;
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    restaurant: order.restaurant,
    deliveryAddress: {
      label: snap.label,
      line1: snap.line1,
      line2: snap.line2 ?? null,
      city: snap.city,
      pincode: snap.pincode ?? null,
      lat: snap.lat,
      lng: snap.lng,
    },
    items: order.items.map((item) => ({
      id: item.id,
      dishId: item.dishId,
      dishName: item.dishNameSnapshot,
      vegType: item.vegTypeSnapshot,
      allergens: item.allergensSnapshot as Allergen[],
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
    })),
    currency: 'INR',
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    platformFee: order.platformFee,
    tax: order.tax,
    total: order.total,
    etaMinutes: order.etaMinutes,
    etaLabel: `~${order.etaMinutes} mins (est.)`,
    highValueApproved: order.highValueApproved,
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    cancelReason: order.cancelReason,
    placedAt: order.placedAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    statusEvents: order.statusEvents.map((e) => ({
      id: e.id,
      status: e.status,
      message: e.message,
      actor: e.actor,
      createdAt: e.createdAt.toISOString(),
    })),
  };
}

function validateCartItemsAgainstPolicy(
  items: Array<{
    dish: {
      id: string;
      name: string;
      vegType: 'veg' | 'egg' | 'nonveg';
      jainFriendly: boolean;
      allergens: string[];
    };
  }>,
  profile: { diet: 'jain' | 'veg' | 'eggetarian' | 'nonveg'; allergens: string[] } | null,
  extraAllergens?: readonly string[],
): void {
  if (!profile && (!extraAllergens || extraAllergens.length === 0)) {
    return;
  }
  const effectiveProfile = {
    diet: profile?.diet ?? 'nonveg',
    allergens: profile?.allergens ?? [],
    extraAllergens,
  };

  for (const item of items) {
    const result = evaluateDishPolicy(item.dish, effectiveProfile);
    if (result.allergenConflicts.length > 0) {
      throw new AppError(
        ERROR_CODES.ALLERGEN_VIOLATION,
        422,
        `Cart item '${item.dish.name}' (${item.dish.id}) conflicts with blocked allergen(s): ${result.allergenConflicts.join(', ')}.`,
        { dishId: item.dish.id, blockedAllergens: result.allergenConflicts },
      );
    }
    if (result.dietViolation) {
      throw new AppError(
        ERROR_CODES.DIET_VIOLATION,
        422,
        `Cart item '${item.dish.name}' (${item.dish.id}) violates your '${effectiveProfile.diet}' diet.`,
        { dishId: item.dish.id, diet: effectiveProfile.diet },
      );
    }
  }
}

export async function previewOrder(
  userId: string,
  input?: {
    addressId?: string;
    statedAllergens?: string[];
    maxBudget?: number;
    highValueAcknowledged?: boolean;
  },
): Promise<OrderPreviewDto> {
  const env = getEnv();

  const [cart, profile] = await Promise.all([
    prisma.cart.findUnique({
      where: { userId },
      include: {
        restaurant: true,
        address: true,
        items: {
          include: { dish: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    }),
    prisma.userProfile.findUnique({ where: { userId } }),
  ]);

  if (!cart || cart.items.length === 0 || !cart.restaurant) {
    throw new AppError(ERROR_CODES.CART_EMPTY, 400, 'Your cart is empty.');
  }

  if (!isRestaurantAvailable(cart.restaurant)) {
    throw new AppError(
      ERROR_CODES.RESTAURANT_CLOSED,
      409,
      `Restaurant '${cart.restaurant.name}' (${cart.restaurant.id}) is currently closed and cannot accept orders.`,
      { restaurantId: cart.restaurant.id, isOpen: false },
    );
  }

  // Re-validate every cart item against current profile & any stated allergens
  validateCartItemsAgainstPolicy(cart.items, profile, input?.statedAllergens);

  // Resolve and verify ownership of delivery address
  let deliveryAddress = null;
  if (input?.addressId) {
    deliveryAddress = await prisma.address.findFirst({
      where: { id: input.addressId, userId },
    });
    if (!deliveryAddress) {
      throw new AppError(ERROR_CODES.ADDRESS_NOT_FOUND, 404, 'Delivery address not found.');
    }
  } else if (cart.address && cart.address.userId === userId) {
    deliveryAddress = cart.address;
  } else {
    deliveryAddress = await prisma.address.findFirst({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
  }

  if (!deliveryAddress) {
    const city = (profile?.defaultCity ?? cart.restaurant.city) as City;
    const center = await getCityCenterFromDataset(city);
    deliveryAddress = await prisma.address.create({
      data: {
        userId,
        label: 'Default City Center',
        line1: `${city} City Centre`,
        city,
        lat: center.lat,
        lng: center.lng,
        isDefault: true,
      },
    });
  }

  const addressSnapshot: AddressSnapshot = {
    id: deliveryAddress.id,
    label: deliveryAddress.label,
    line1: deliveryAddress.line1,
    line2: deliveryAddress.line2,
    city: deliveryAddress.city,
    pincode: deliveryAddress.pincode,
    lat: deliveryAddress.lat,
    lng: deliveryAddress.lng,
  };

  const items = cart.items.map((item) => ({
    id: item.id,
    dishId: item.dishId,
    dishName: item.dish.name,
    vegType: item.dish.vegType,
    jainFriendly: item.dish.jainFriendly,
    spiceLevel: item.dish.spiceLevel,
    allergens: item.dish.allergens as Allergen[],
    prepMinutes: item.dish.prepMinutes,
    quantity: item.quantity,
    unitPrice: item.dish.price,
    lineTotal: item.dish.price * item.quantity,
    notes: item.notes,
  }));

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const pricing = computeOrderPricing(subtotal, getServerPricingConfig());
  const maxPrep = Math.max(...items.map((i) => i.prepMinutes));

  const eta = calculateEta({
    prepMinutes: maxPrep,
    restaurantLat: cart.restaurant.lat,
    restaurantLng: cart.restaurant.lng,
    deliveryLat: deliveryAddress.lat,
    deliveryLng: deliveryAddress.lng,
  });

  const cartHash = computeCartSnapshotHash({
    userId,
    cartId: cart.id,
    cartVersion: cart.version,
    restaurantId: cart.restaurant.id,
    addressId: deliveryAddress.id,
    addressLine1: deliveryAddress.line1,
    addressCity: deliveryAddress.city,
    addressLat: deliveryAddress.lat,
    addressLng: deliveryAddress.lng,
    items: items.map((i) => ({ dishId: i.dishId, quantity: i.quantity, unitPrice: i.unitPrice })),
    subtotal: pricing.subtotal,
    deliveryFee: pricing.deliveryFee,
    platformFee: pricing.platformFee,
    tax: pricing.tax,
    total: pricing.total,
  });

  const rawConfirmationId = generateConfirmationToken();
  const tokenHash = hashConfirmationToken(rawConfirmationId);
  const expiresAt = new Date(Date.now() + env.CONFIRMATION_TTL_MINUTES * 60 * 1000);

  const highValueApproved =
    pricing.requiresHighValueApproval && input?.highValueAcknowledged === true;

  await prisma.orderConfirmation.create({
    data: {
      tokenHash,
      userId,
      cartId: cart.id,
      cartVersion: cart.version,
      cartHash,
      subtotal: pricing.subtotal,
      totalAmount: pricing.total,
      addressId: deliveryAddress.id,
      deliveryAddressSnapshot: addressSnapshot as unknown as Prisma.InputJsonValue,
      requiresHighValueApproval: pricing.requiresHighValueApproval,
      highValueApproved,
      expiresAt,
    },
  });

  const userBudget = input?.maxBudget ?? profile?.defaultBudget ?? null;

  return {
    confirmationId: rawConfirmationId,
    expiresAt: expiresAt.toISOString(),
    cartId: cart.id,
    cartVersion: cart.version,
    restaurant: {
      id: cart.restaurant.id,
      name: cart.restaurant.name,
      city: cart.restaurant.city,
      cuisine: cart.restaurant.cuisine,
      isOpen: cart.restaurant.isOpen,
    },
    deliveryAddress: addressSnapshot,
    items,
    itemCount,
    currency: 'INR',
    subtotal: pricing.subtotal,
    deliveryFee: pricing.deliveryFee,
    platformFee: pricing.platformFee,
    tax: pricing.tax,
    total: pricing.total,
    eta,
    requiresHighValueApproval: pricing.requiresHighValueApproval,
    highValueApproved,
    highValueThresholdInr: pricing.highValueThresholdInr,
    budgetStatus: {
      userBudget,
      exceedsBudget: userBudget !== null && pricing.total > userBudget,
    },
  };
}

export async function acknowledgeHighValueOrder(
  userId: string,
  confirmationId: string,
): Promise<{ confirmationId: string; highValueApproved: true; totalAmount: number }> {
  const tokenHash = hashConfirmationToken(confirmationId.trim());
  const confirmation = await prisma.orderConfirmation.findFirst({
    where: { tokenHash, userId },
  });

  if (!confirmation) {
    throw new AppError(ERROR_CODES.CONFIRMATION_INVALID, 404, 'Confirmation ID not found.');
  }
  if (confirmation.usedAt !== null) {
    throw new AppError(
      ERROR_CODES.CONFIRMATION_ALREADY_USED,
      409,
      'Confirmation ID has already been used.',
    );
  }
  if (confirmation.expiresAt.getTime() <= Date.now()) {
    throw new AppError(ERROR_CODES.CONFIRMATION_EXPIRED, 409, 'Confirmation ID has expired.');
  }

  await prisma.orderConfirmation.update({
    where: { id: confirmation.id },
    data: { highValueApproved: true },
  });

  return {
    confirmationId,
    highValueApproved: true,
    totalAmount: confirmation.totalAmount,
  };
}

export async function placeOrder(
  userId: string,
  input: { confirmationId?: string; highValueApproved?: boolean },
): Promise<OrderDto> {
  const rawToken = input.confirmationId?.trim();
  if (!rawToken) {
    throw new AppError(
      ERROR_CODES.CONFIRMATION_REQUIRED,
      400,
      'A valid confirmationId from preview_order is required before placing an order.',
    );
  }

  const tokenHash = hashConfirmationToken(rawToken);
  const createdOrder = await prisma.$transaction(async (tx) => {
    const confirmation = await tx.orderConfirmation.findUnique({
      where: { tokenHash },
      include: { address: true },
    });

    if (!confirmation || confirmation.userId !== userId) {
      throw new AppError(
        ERROR_CODES.CONFIRMATION_INVALID,
        404,
        'Invalid confirmation ID for this account.',
      );
    }

    if (confirmation.usedAt !== null) {
      throw new AppError(
        ERROR_CODES.CONFIRMATION_ALREADY_USED,
        409,
        'This confirmation ID has already been used. Please request a new order preview.',
      );
    }

    if (confirmation.expiresAt.getTime() <= Date.now()) {
      throw new AppError(
        ERROR_CODES.CONFIRMATION_EXPIRED,
        409,
        'This confirmation ID has expired. Please request a new order preview.',
      );
    }

    const [cart, profile] = await Promise.all([
      tx.cart.findUnique({
        where: { userId },
        include: {
          restaurant: true,
          items: { include: { dish: true }, orderBy: { createdAt: 'asc' } },
        },
      }),
      tx.userProfile.findUnique({ where: { userId } }),
    ]);

    if (!cart || cart.items.length === 0 || !cart.restaurant) {
      throw new AppError(ERROR_CODES.CART_EMPTY, 400, 'Your cart is empty.');
    }

    if (cart.id !== confirmation.cartId || cart.version !== confirmation.cartVersion) {
      throw new AppError(
        ERROR_CODES.CART_CHANGED_SINCE_PREVIEW,
        409,
        'Your cart changed after the order preview was generated. Please preview again.',
      );
    }

    if (!isRestaurantAvailable(cart.restaurant)) {
      throw new AppError(
        ERROR_CODES.RESTAURANT_CLOSED,
        409,
        `Restaurant '${cart.restaurant.name}' (${cart.restaurant.id}) is currently closed.`,
        { restaurantId: cart.restaurant.id, isOpen: false },
      );
    }

    // Re-run dietary & allergen policy checks inside transaction
    validateCartItemsAgainstPolicy(cart.items, profile);

    const address = confirmation.address;
    if (address.userId !== userId) {
      throw new AppError(ERROR_CODES.ADDRESS_NOT_FOUND, 404, 'Delivery address not found.');
    }

    const subtotal = cart.items.reduce((sum, i) => sum + i.dish.price * i.quantity, 0);
    const pricing = computeOrderPricing(subtotal, getServerPricingConfig());

    const currentHash = computeCartSnapshotHash({
      userId,
      cartId: cart.id,
      cartVersion: cart.version,
      restaurantId: cart.restaurant.id,
      addressId: address.id,
      addressLine1: address.line1,
      addressCity: address.city,
      addressLat: address.lat,
      addressLng: address.lng,
      items: cart.items.map((i) => ({
        dishId: i.dishId,
        quantity: i.quantity,
        unitPrice: i.dish.price,
      })),
      subtotal: pricing.subtotal,
      deliveryFee: pricing.deliveryFee,
      platformFee: pricing.platformFee,
      tax: pricing.tax,
      total: pricing.total,
    });

    if (currentHash !== confirmation.cartHash) {
      throw new AppError(
        ERROR_CODES.CART_CHANGED_SINCE_PREVIEW,
        409,
        'Cart or checkout details changed since preview. Please preview again.',
      );
    }

    const highValueApproved = confirmation.highValueApproved || input.highValueApproved === true;
    if (pricing.requiresHighValueApproval && !highValueApproved) {
      throw new AppError(
        ERROR_CODES.HIGH_VALUE_APPROVAL_REQUIRED,
        409,
        `This order total (₹${pricing.total}) exceeds ₹${pricing.highValueThresholdInr}. Explicit high-value approval is required before placing the order.`,
        {
          total: pricing.total,
          threshold: pricing.highValueThresholdInr,
          requiresHighValueApproval: true,
        },
      );
    }

    // Atomic single-use claim prevents concurrent replay attacks
    const claimed = await tx.orderConfirmation.updateMany({
      where: { id: confirmation.id, usedAt: null },
      data: { usedAt: new Date(), highValueApproved },
    });
    if (claimed.count !== 1) {
      throw new AppError(
        ERROR_CODES.CONFIRMATION_ALREADY_USED,
        409,
        'This confirmation ID has already been redeemed.',
      );
    }

    const maxPrep = Math.max(...cart.items.map((i) => i.dish.prepMinutes));
    const eta = calculateEta({
      prepMinutes: maxPrep,
      restaurantLat: cart.restaurant.lat,
      restaurantLng: cart.restaurant.lng,
      deliveryLat: address.lat,
      deliveryLng: address.lng,
    });

    const addressSnapshot: AddressSnapshot = {
      id: address.id,
      label: address.label,
      line1: address.line1,
      line2: address.line2,
      city: address.city,
      pincode: address.pincode,
      lat: address.lat,
      lng: address.lng,
    };

    const order = await tx.order.create({
      data: {
        orderNumber: generateOrderNumber(),
        userId,
        restaurantId: cart.restaurant.id,
        addressId: address.id,
        deliveryAddressSnapshot: addressSnapshot as unknown as Prisma.InputJsonValue,
        status: 'PLACED',
        subtotal: pricing.subtotal,
        deliveryFee: pricing.deliveryFee,
        platformFee: pricing.platformFee,
        tax: pricing.tax,
        total: pricing.total,
        etaMinutes: eta.totalMinutes,
        confirmationId: confirmation.id,
        highValueApproved,
        items: {
          create: cart.items.map((i) => ({
            dishId: i.dishId,
            dishNameSnapshot: i.dish.name,
            vegTypeSnapshot: i.dish.vegType,
            allergensSnapshot: i.dish.allergens,
            quantity: i.quantity,
            unitPrice: i.dish.price,
            lineTotal: i.dish.price * i.quantity,
          })),
        },
        statusEvents: {
          create: {
            status: 'PLACED',
            actor: 'USER',
            message: 'Order placed and sent to the restaurant.',
          },
        },
      },
      include: {
        restaurant: { select: { id: true, name: true, city: true, cuisine: true } },
        items: true,
        statusEvents: { orderBy: { createdAt: 'asc' } },
      },
    });

    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cart.update({
      where: { id: cart.id },
      data: { restaurantId: null, version: { increment: 1 } },
    });

    return order;
  });

  scheduleOrderSimulation(createdOrder.id);
  return mapOrderDto(createdOrder);
}

export async function listOrders(
  userId: string,
  options?: { status?: OrderStatus; limit?: number },
): Promise<OrderDto[]> {
  const rows = await prisma.order.findMany({
    where: {
      userId,
      ...(options?.status ? { status: options.status } : {}),
    },
    include: {
      restaurant: { select: { id: true, name: true, city: true, cuisine: true } },
      items: true,
      statusEvents: { orderBy: { createdAt: 'asc' } },
    },
    orderBy: { placedAt: 'desc' },
    take: options?.limit ?? 25,
  });

  return rows.map(mapOrderDto);
}

export async function getOrderById(userId: string, orderId: string): Promise<OrderDto> {
  const row = await prisma.order.findFirst({
    where: { id: orderId, userId },
    include: {
      restaurant: { select: { id: true, name: true, city: true, cuisine: true } },
      items: true,
      statusEvents: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!row) {
    throw new AppError(ERROR_CODES.ORDER_NOT_FOUND, 404, 'Order not found.');
  }
  return mapOrderDto(row);
}

export async function cancelOrder(
  userId: string,
  orderId: string,
  reason?: string,
): Promise<OrderDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, userId },
    });
    if (!order) {
      throw new AppError(ERROR_CODES.ORDER_NOT_FOUND, 404, 'Order not found.');
    }

    if (!canCancelOrderStatus(order.status)) {
      throw new AppError(
        ERROR_CODES.ORDER_NOT_CANCELLABLE,
        409,
        `Order in status '${order.status}' can no longer be cancelled.`,
        { currentStatus: order.status },
      );
    }

    const res = await tx.order.update({
      where: { id: order.id },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelReason: reason ?? 'Cancelled by user',
      },
      include: {
        restaurant: { select: { id: true, name: true, city: true, cuisine: true } },
        items: true,
        statusEvents: { orderBy: { createdAt: 'asc' } },
      },
    });

    const event = await tx.orderStatusEvent.create({
      data: {
        orderId: order.id,
        status: 'CANCELLED',
        actor: 'USER',
        message: reason ? `Order cancelled: ${reason}` : 'Order cancelled by user.',
      },
    });

    res.statusEvents.push(event);
    return res;
  });

  stopOrderSimulation(orderId);
  return mapOrderDto(updated);
}
