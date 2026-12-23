import {
  ALLOWED_ORDER_TRANSITIONS,
  CANCELLABLE_ORDER_STATUSES,
  DEFAULT_DELIVERY_FEE_INR,
  DEFAULT_PLATFORM_FEE_INR,
  DEFAULT_TAX_RATE,
  FREE_DELIVERY_THRESHOLD_INR,
  HIGH_VALUE_ORDER_THRESHOLD_INR,
  UNTRUSTED_VENDOR_DATA_NOTE,
} from '../constants.js';
import type { DietType, OrderStatus, VegType } from '../types.js';
import { normalizeAllergens } from './allergens.js';

export interface PolicyDish {
  id: string;
  name: string;
  vegType: VegType;
  jainFriendly: boolean;
  allergens: readonly string[];
}

export interface PolicyProfile {
  diet: DietType;
  allergens: readonly string[];
  extraAllergens?: readonly string[];
  defaultBudget?: number | null;
}

export interface PolicyResult {
  allowed: boolean;
  dietViolation: string | null;
  allergenConflicts: string[];
  reasons: string[];
}

export interface OrderPricingConfig {
  deliveryFeeInr?: number;
  platformFeeInr?: number;
  freeDeliveryThresholdInr?: number;
  taxRate?: number;
}

export interface OrderPricingBreakdown {
  subtotal: number;
  deliveryFee: number;
  platformFee: number;
  tax: number;
  total: number;
  requiresHighValueApproval: boolean;
  highValueThresholdInr: number;
}

/**
 * Strict dietary compatibility rule:
 * - veg:        vegType === 'veg' (and no 'egg' allergen)
 * - jain:       vegType === 'veg' && jainFriendly === true (and no 'egg' allergen)
 * - eggetarian: vegType === 'veg' || vegType === 'egg' (never 'nonveg')
 * - nonveg:     veg, egg, and nonveg allowed
 */
export function checkDietRule(
  diet: DietType,
  dish: Pick<PolicyDish, 'vegType' | 'jainFriendly' | 'allergens'>,
): string | null {
  const dishAllergens = normalizeAllergens(dish.allergens);
  switch (diet) {
    case 'jain':
      if (dish.vegType !== 'veg' || !dish.jainFriendly || dishAllergens.includes('egg')) {
        return `Dish is not Jain-friendly (veg_type=${dish.vegType}, jain_friendly=${dish.jainFriendly}).`;
      }
      return null;
    case 'veg':
      if (dish.vegType !== 'veg' || dishAllergens.includes('egg')) {
        return `Dish is not vegetarian (veg_type=${dish.vegType}).`;
      }
      return null;
    case 'eggetarian':
      if (dish.vegType !== 'veg' && dish.vegType !== 'egg') {
        return `Dish is not compatible with an eggetarian diet (veg_type=${dish.vegType}).`;
      }
      return null;
    case 'nonveg':
      return null;
  }
}

export function checkAllergenConflicts(
  restrictedAllergens: readonly string[],
  dishAllergens: readonly string[],
): string[] {
  const blocked = new Set(normalizeAllergens(restrictedAllergens));
  if (blocked.size === 0) return [];
  return normalizeAllergens(dishAllergens).filter((a) => blocked.has(a));
}

export function evaluateDishPolicy(dish: PolicyDish, profile: PolicyProfile): PolicyResult {
  const combinedAllergens = [
    ...profile.allergens,
    ...(profile.extraAllergens ?? []),
  ];
  const allergenConflicts = checkAllergenConflicts(combinedAllergens, dish.allergens);
  const dietViolation = checkDietRule(profile.diet, dish);
  const reasons: string[] = [];

  if (allergenConflicts.length > 0) {
    reasons.push(`Contains blocked allergen(s): ${allergenConflicts.join(', ')}.`);
  }
  if (dietViolation) {
    reasons.push(dietViolation);
  }

  return {
    allowed: reasons.length === 0,
    dietViolation,
    allergenConflicts,
    reasons,
  };
}

export function isRestaurantAvailable(restaurant: { isOpen: boolean }): boolean {
  return restaurant.isOpen === true;
}

export function requiresHighValueApproval(totalInr: number): boolean {
  return totalInr > HIGH_VALUE_ORDER_THRESHOLD_INR;
}

/**
 * Deterministic transparent price breakdown (all integer INR).
 */
export function computeOrderPricing(
  subtotal: number,
  config?: OrderPricingConfig,
): OrderPricingBreakdown {
  if (subtotal <= 0) {
    return {
      subtotal: 0,
      deliveryFee: 0,
      platformFee: 0,
      tax: 0,
      total: 0,
      requiresHighValueApproval: false,
      highValueThresholdInr: HIGH_VALUE_ORDER_THRESHOLD_INR,
    };
  }

  const baseDeliveryFee = config?.deliveryFeeInr ?? DEFAULT_DELIVERY_FEE_INR;
  const freeThreshold = config?.freeDeliveryThresholdInr ?? FREE_DELIVERY_THRESHOLD_INR;
  const platformFee = config?.platformFeeInr ?? DEFAULT_PLATFORM_FEE_INR;
  const taxRate = config?.taxRate ?? DEFAULT_TAX_RATE;

  const deliveryFee = subtotal >= freeThreshold ? 0 : baseDeliveryFee;
  const tax = Math.round(subtotal * taxRate);
  const total = subtotal + deliveryFee + platformFee + tax;

  return {
    subtotal,
    deliveryFee,
    platformFee,
    tax,
    total,
    requiresHighValueApproval: requiresHighValueApproval(total),
    highValueThresholdInr: HIGH_VALUE_ORDER_THRESHOLD_INR,
  };
}

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_ORDER_TRANSITIONS[from].includes(to);
}

export function canCancelOrderStatus(status: OrderStatus): boolean {
  return (CANCELLABLE_ORDER_STATUSES as readonly string[]).includes(status);
}

export function wrapUntrustedVendorText(description: string): {
  description: string;
  _securityNote: string;
} {
  return {
    description,
    _securityNote: UNTRUSTED_VENDOR_DATA_NOTE,
  };
}
