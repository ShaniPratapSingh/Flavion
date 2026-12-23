import {
  ERROR_CODES,
  MAX_ITEM_QUANTITY,
  computeOrderPricing,
  evaluateDishPolicy,
  isRestaurantAvailable,
  type Allergen,
  type CartDto,
  type City,
} from '@twiggy/shared';
import { getEnv } from '../config/env.js';
import { prisma } from '../db/client.js';
import { AppError } from '../errors/app-error.js';
import { calculateEta, getCityCenterFromDataset } from './eta.service.js';

export function getServerPricingConfig() {
  const env = getEnv();
  return {
    deliveryFeeInr: env.DELIVERY_FEE_INR,
    platformFeeInr: env.PLATFORM_FEE_INR,
    freeDeliveryThresholdInr: env.FREE_DELIVERY_THRESHOLD_INR,
    taxRate: env.TAX_RATE,
  };
}

export function computeCartTotals(subtotal: number) {
  return computeOrderPricing(subtotal, getServerPricingConfig());
}

async function getOrCreateCart(userId: string) {
  return prisma.cart.upsert({
    where: { userId },
    update: {},
    create: { userId, currency: 'INR', version: 0 },
  });
}

function assertDishAllowedForProfile(
  dish: {
    id: string;
    name: string;
    vegType: 'veg' | 'egg' | 'nonveg';
    jainFriendly: boolean;
    allergens: string[];
  },
  profile: { diet: 'jain' | 'veg' | 'eggetarian' | 'nonveg'; allergens: string[] } | null,
): void {
  if (!profile) return;
  const safety = evaluateDishPolicy(dish, profile);

  if (safety.allergenConflicts.length > 0) {
    throw new AppError(
      ERROR_CODES.ALLERGEN_VIOLATION,
      422,
      `'${dish.name}' (${dish.id}) contains blocked allergen(s): ${safety.allergenConflicts.join(', ')}.`,
      { dishId: dish.id, blockedAllergens: safety.allergenConflicts },
    );
  }

  if (safety.dietViolation) {
    throw new AppError(
      ERROR_CODES.DIET_VIOLATION,
      422,
      `'${dish.name}' (${dish.id}) violates your '${profile.diet}' dietary preference.`,
      {
        dishId: dish.id,
        diet: profile.diet,
        vegType: dish.vegType,
        jainFriendly: dish.jainFriendly,
      },
    );
  }
}

export async function getCart(userId: string): Promise<CartDto> {
  const cartRow = await getOrCreateCart(userId);
  const [full, profile] = await Promise.all([
    prisma.cart.findUniqueOrThrow({
      where: { id: cartRow.id },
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

  const effectiveAddress =
    full.address ??
    (await prisma.address.findFirst({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    }));

  const items = full.items.map((item) => ({
    id: item.id,
    dishId: item.dishId,
    dishName: item.dish.name,
    vegType: item.dish.vegType,
    jainFriendly: item.dish.jainFriendly,
    spiceLevel: item.dish.spiceLevel,
    allergens: item.dish.allergens as Allergen[],
    prepMinutes: item.dish.prepMinutes,
    quantity: item.quantity,
    unitPrice: item.dish.price, // Always use authoritative DB price
    lineTotal: item.dish.price * item.quantity,
    notes: item.notes,
  }));

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const pricing = computeCartTotals(subtotal);

  let eta = null;
  if (full.restaurant && items.length > 0) {
    const maxPrepMinutes = Math.max(...items.map((i) => i.prepMinutes));
    const deliveryCoords = effectiveAddress
      ? { lat: effectiveAddress.lat, lng: effectiveAddress.lng }
      : await getCityCenterFromDataset(full.restaurant.city as City);

    eta = calculateEta({
      prepMinutes: maxPrepMinutes,
      restaurantLat: full.restaurant.lat,
      restaurantLng: full.restaurant.lng,
      deliveryLat: deliveryCoords.lat,
      deliveryLng: deliveryCoords.lng,
    });
  }

  const userBudget = profile?.defaultBudget ?? null;

  return {
    id: full.id,
    version: full.version,
    restaurant: full.restaurant
      ? {
          id: full.restaurant.id,
          name: full.restaurant.name,
          city: full.restaurant.city,
          cuisine: full.restaurant.cuisine,
          isOpen: full.restaurant.isOpen,
          rating: full.restaurant.rating,
          lat: full.restaurant.lat,
          lng: full.restaurant.lng,
        }
      : null,
    address: effectiveAddress
      ? {
          id: effectiveAddress.id,
          label: effectiveAddress.label,
          line1: effectiveAddress.line1,
          line2: effectiveAddress.line2,
          city: effectiveAddress.city,
          pincode: effectiveAddress.pincode,
          lat: effectiveAddress.lat,
          lng: effectiveAddress.lng,
          isDefault: effectiveAddress.isDefault,
          createdAt: effectiveAddress.createdAt.toISOString(),
        }
      : null,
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
    highValueThresholdInr: pricing.highValueThresholdInr,
    budgetStatus: {
      userBudget,
      exceedsBudget: userBudget !== null && pricing.total > userBudget,
    },
    updatedAt: full.updatedAt.toISOString(),
  };
}

export async function addItemToCart(
  userId: string,
  input: { dishId: string; quantity: number; notes?: string },
): Promise<CartDto> {
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > MAX_ITEM_QUANTITY) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      400,
      `Quantity must be an integer between 1 and ${MAX_ITEM_QUANTITY}.`,
    );
  }

  const dish = await prisma.dish.findUnique({
    where: { id: input.dishId },
    include: { restaurant: true },
  });
  if (!dish) {
    throw new AppError(ERROR_CODES.DISH_NOT_FOUND, 404, `Dish '${input.dishId}' not found.`);
  }

  if (!isRestaurantAvailable(dish.restaurant)) {
    throw new AppError(
      ERROR_CODES.RESTAURANT_CLOSED,
      409,
      `Restaurant '${dish.restaurant.name}' (${dish.restaurant.id}) is currently closed and cannot accept orders.`,
      { restaurantId: dish.restaurant.id, isOpen: false },
    );
  }

  const profile = await prisma.userProfile.findUnique({ where: { userId } });
  assertDishAllowedForProfile(dish, profile);

  const cart = await getOrCreateCart(userId);
  const existingItemsCount = await prisma.cartItem.count({ where: { cartId: cart.id } });

  if (existingItemsCount > 0 && cart.restaurantId && cart.restaurantId !== dish.restaurantId) {
    throw new AppError(
      ERROR_CODES.CART_RESTAURANT_MISMATCH,
      409,
      `Your cart currently contains items from restaurant '${cart.restaurantId}'. Clear your cart before adding items from '${dish.restaurantId}'.`,
      { currentRestaurantId: cart.restaurantId, requestedRestaurantId: dish.restaurantId },
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.cart.update({
      where: { id: cart.id },
      data: {
        restaurantId: dish.restaurantId,
        version: { increment: 1 },
      },
    });

    const existingItem = await tx.cartItem.findUnique({
      where: { cartId_dishId: { cartId: cart.id, dishId: dish.id } },
    });

    if (existingItem) {
      const nextQty = existingItem.quantity + input.quantity;
      if (nextQty > MAX_ITEM_QUANTITY) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          400,
          `Combined quantity cannot exceed ${MAX_ITEM_QUANTITY} per dish.`,
        );
      }
      await tx.cartItem.update({
        where: { id: existingItem.id },
        data: {
          quantity: nextQty,
          unitPrice: dish.price,
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });
    } else {
      await tx.cartItem.create({
        data: {
          cartId: cart.id,
          dishId: dish.id,
          quantity: input.quantity,
          unitPrice: dish.price,
          notes: input.notes ?? null,
        },
      });
    }
  });

  return getCart(userId);
}

export async function updateCartItemQuantity(
  userId: string,
  dishId: string,
  input: { quantity: number; notes?: string | null },
): Promise<CartDto> {
  if (!Number.isInteger(input.quantity) || input.quantity < 0 || input.quantity > MAX_ITEM_QUANTITY) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      400,
      `Quantity must be an integer between 0 and ${MAX_ITEM_QUANTITY}.`,
    );
  }

  const cart = await getOrCreateCart(userId);
  const item = await prisma.cartItem.findUnique({
    where: { cartId_dishId: { cartId: cart.id, dishId } },
    include: { dish: { include: { restaurant: true } } },
  });

  if (!item) {
    throw new AppError(ERROR_CODES.DISH_NOT_FOUND, 404, `Dish '${dishId}' is not in your cart.`);
  }

  if (input.quantity === 0) {
    return removeItemFromCart(userId, dishId);
  }

  if (!isRestaurantAvailable(item.dish.restaurant)) {
    throw new AppError(
      ERROR_CODES.RESTAURANT_CLOSED,
      409,
      `Restaurant '${item.dish.restaurant.name}' (${item.dish.restaurant.id}) is currently closed.`,
      { restaurantId: item.dish.restaurant.id, isOpen: false },
    );
  }

  // Re-validate against current user profile (diet & allergens)
  const profile = await prisma.userProfile.findUnique({ where: { userId } });
  assertDishAllowedForProfile(item.dish, profile);

  await prisma.$transaction([
    prisma.cartItem.update({
      where: { id: item.id },
      data: {
        quantity: input.quantity,
        unitPrice: item.dish.price,
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    }),
    prisma.cart.update({
      where: { id: cart.id },
      data: { version: { increment: 1 } },
    }),
  ]);

  return getCart(userId);
}

export async function removeItemFromCart(userId: string, dishId: string): Promise<CartDto> {
  const cart = await getOrCreateCart(userId);
  const deleted = await prisma.cartItem.deleteMany({
    where: { cartId: cart.id, dishId },
  });
  if (deleted.count === 0) {
    throw new AppError(ERROR_CODES.DISH_NOT_FOUND, 404, `Dish '${dishId}' is not in your cart.`);
  }

  const remaining = await prisma.cartItem.count({ where: { cartId: cart.id } });
  await prisma.cart.update({
    where: { id: cart.id },
    data: {
      ...(remaining === 0 ? { restaurantId: null } : {}),
      version: { increment: 1 },
    },
  });

  return getCart(userId);
}

export async function clearCart(userId: string): Promise<CartDto> {
  const cart = await getOrCreateCart(userId);
  await prisma.$transaction([
    prisma.cartItem.deleteMany({ where: { cartId: cart.id } }),
    prisma.cart.update({
      where: { id: cart.id },
      data: { restaurantId: null, version: { increment: 1 } },
    }),
  ]);
  return getCart(userId);
}

export async function setCartAddress(userId: string, addressId: string): Promise<CartDto> {
  const address = await prisma.address.findFirst({ where: { id: addressId, userId } });
  if (!address) {
    throw new AppError(ERROR_CODES.ADDRESS_NOT_FOUND, 404, 'Address not found.');
  }

  const cart = await getOrCreateCart(userId);
  await prisma.cart.update({
    where: { id: cart.id },
    data: { addressId: address.id, version: { increment: 1 } },
  });
  return getCart(userId);
}
