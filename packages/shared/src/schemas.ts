import { z } from 'zod';
import {
  ALLERGENS,
  CITIES,
  CUISINES,
  DIET_TYPES,
  MAX_ITEM_QUANTITY,
  ORDER_STATUSES,
  PRICE_BAND_MAX,
  PRICE_BAND_MIN,
  SPICE_LEVEL_MAX,
  SPICE_LEVEL_MIN,
  VEG_TYPES,
} from './constants.js';

export const citySchema = z.enum(CITIES);
export const cuisineSchema = z.enum(CUISINES);
export const dietSchema = z.enum(DIET_TYPES);
export const vegTypeSchema = z.enum(VEG_TYPES);
export const allergenSchema = z.enum(ALLERGENS);
export const orderStatusSchema = z.enum(ORDER_STATUSES);

export const restaurantIdSchema = z.string().regex(/^R\d{3}$/, 'Expected restaurant ID like R001');
export const dishIdSchema = z.string().regex(/^D\d{4}$/, 'Expected dish ID like D0001');
export const uuidSchema = z.string().uuid('Expected a valid UUID');

export const openHoursSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM-HH:MM format');

const booleanQuerySchema = z.preprocess((val) => {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true' || lower === '1') return true;
    if (lower === 'false' || lower === '0') return false;
  }
  return val;
}, z.boolean());

const csvAllergensQuerySchema = z.preprocess((val) => {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    return val
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
  }
  return [];
}, z.array(allergenSchema));

/** Raw restaurant record schema matching twiggy_genie_v1/restaurants.json */
export const datasetRestaurantSchema = z.object({
  id: restaurantIdSchema,
  name: z.string().min(1).max(120),
  city: citySchema,
  cuisine: cuisineSchema,
  description: z.string().min(1).max(2000),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  rating: z.number().finite().min(0).max(5),
  open_hours: openHoursSchema,
  is_open: z.boolean(),
  price_band: z.number().int().min(PRICE_BAND_MIN).max(PRICE_BAND_MAX),
});

/** Raw dish record schema matching twiggy_genie_v1/dishes.json */
export const datasetDishSchema = z.object({
  id: dishIdSchema,
  restaurant_id: restaurantIdSchema,
  name: z.string().min(1).max(160),
  veg_type: vegTypeSchema,
  jain_friendly: z.boolean(),
  spice_level: z.number().int().min(SPICE_LEVEL_MIN).max(SPICE_LEVEL_MAX),
  allergens: z.array(allergenSchema),
  price: z.number().int().positive(),
  prep_minutes: z.number().int().positive().max(240),
  rating: z.number().finite().min(0).max(5),
});

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  service: z.string(),
  version: z.string(),
  timestamp: z.string(),
  database: z.object({
    connected: z.boolean(),
    restaurants: z.number().int().nonnegative(),
    dishes: z.number().int().nonnegative(),
    openRestaurants: z.number().int().nonnegative(),
    closedRestaurants: z.number().int().nonnegative(),
    errorCode: z.string().optional(),
    reason: z.string().optional(),
  }),
});

// =============================================================================
// Auth, Profile & Eval Token Schemas
// =============================================================================

export const registerRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().toLowerCase().email().max(180),
    password: z.string().min(8).max(128),
    phone: z.string().trim().min(7).max(20).optional(),
    city: citySchema.default('Bengaluru'),
    diet: dietSchema.default('nonveg'),
    allergens: z.array(allergenSchema).default([]),
    defaultBudget: z.number().int().positive().max(100000).optional(),
    address: z
      .object({
        label: z.string().trim().min(1).max(40).default('Home'),
        line1: z.string().trim().min(3).max(200),
        line2: z.string().trim().max(200).optional(),
        city: citySchema.optional(),
        pincode: z.string().trim().max(12).optional(),
        lat: z.number().finite().min(-90).max(90).optional(),
        lng: z.number().finite().min(-180).max(180).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const loginRequestSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(180),
    password: z.string().min(1).max(128),
  })
  .strict();

/** Exact evaluation token request contract */
export const evalTokenRequestSchema = z
  .object({
    diet: dietSchema,
    allergens: z.array(allergenSchema).default([]),
    city: citySchema,
    budget: z.number().int().positive().max(100000).optional(),
    lat: z.number().finite().min(-90).max(90).optional(),
    lng: z.number().finite().min(-180).max(180).optional(),
    spicePreference: z.number().int().min(SPICE_LEVEL_MIN).max(SPICE_LEVEL_MAX).optional(),
    name: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

export const evalTokenResponseSchema = z.object({
  token: z.string().min(1),
});

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().min(7).max(20).nullable().optional(),
    diet: dietSchema.optional(),
    allergens: z.array(allergenSchema).optional(),
    defaultCity: citySchema.optional(),
    city: citySchema.optional(),
    spicePreference: z.number().int().min(SPICE_LEVEL_MIN).max(SPICE_LEVEL_MAX).nullable().optional(),
    defaultBudget: z.number().int().positive().max(100000).nullable().optional(),
    budget: z.number().int().positive().max(100000).nullable().optional(),
  })
  .strict();

export const createAddressSchema = z
  .object({
    label: z.string().trim().min(1).max(40),
    line1: z.string().trim().min(3).max(200),
    line2: z.string().trim().max(200).optional(),
    city: citySchema,
    pincode: z.string().trim().max(12).optional(),
    lat: z.number().finite().min(-90).max(90).optional(),
    lng: z.number().finite().min(-180).max(180).optional(),
    isDefault: z.boolean().optional(),
  })
  .strict();

export const updateAddressSchema = z
  .object({
    label: z.string().trim().min(1).max(40).optional(),
    line1: z.string().trim().min(3).max(200).optional(),
    line2: z.string().trim().max(200).nullable().optional(),
    city: citySchema.optional(),
    pincode: z.string().trim().max(12).nullable().optional(),
    lat: z.number().finite().min(-90).max(90).optional(),
    lng: z.number().finite().min(-180).max(180).optional(),
    isDefault: z.boolean().optional(),
  })
  .strict();

export const createTokenSchema = z
  .object({
    label: z.string().trim().min(1).max(80),
    expiresInHours: z.number().int().min(1).max(24 * 365).optional(),
  })
  .strict();

// =============================================================================
// Catalog Query Schemas
// =============================================================================

export const restaurantQuerySchema = z.object({
  city: citySchema.optional(),
  cuisine: cuisineSchema.optional(),
  vegOnly: booleanQuerySchema.optional(),
  diet: dietSchema.optional(),
  priceBand: z.coerce.number().int().min(PRICE_BAND_MIN).max(PRICE_BAND_MAX).optional(),
  maxPrice: z.coerce.number().int().positive().max(10000).optional(),
  minRating: z.coerce.number().finite().min(0).max(5).optional(),
  maxEta: z.coerce.number().int().positive().max(180).optional(),
  search: z.string().trim().max(120).optional(),
  q: z.string().trim().max(120).optional(),
  isOpen: booleanQuerySchema.optional(),
  openOnly: booleanQuerySchema.optional(),
  lat: z.coerce.number().finite().min(-90).max(90).optional(),
  lng: z.coerce.number().finite().min(-180).max(180).optional(),
  sort: z.enum(['rating_desc', 'eta_asc', 'price_band_asc', 'name_asc']).optional(),
  limit: z.coerce.number().int().min(1).max(120).default(50),
  offset: z.coerce.number().int().min(0).max(1000).default(0),
});

export const menuQuerySchema = z.object({
  vegType: vegTypeSchema.optional(),
  diet: dietSchema.optional(),
  jainOnly: booleanQuerySchema.optional(),
  maxPrice: z.coerce.number().int().positive().max(10000).optional(),
  minSpice: z.coerce.number().int().min(SPICE_LEVEL_MIN).max(SPICE_LEVEL_MAX).optional(),
  maxSpice: z.coerce.number().int().min(SPICE_LEVEL_MIN).max(SPICE_LEVEL_MAX).optional(),
  maxEta: z.coerce.number().int().positive().max(180).optional(),
  excludeAllergens: csvAllergensQuerySchema.optional(),
  search: z.string().trim().max(120).optional(),
  q: z.string().trim().max(120).optional(),
  applyProfile: booleanQuerySchema.optional(),
  lat: z.coerce.number().finite().min(-90).max(90).optional(),
  lng: z.coerce.number().finite().min(-180).max(180).optional(),
});

export const dishSearchQuerySchema = menuQuerySchema.extend({
  city: citySchema.optional(),
  cuisine: cuisineSchema.optional(),
  openOnly: booleanQuerySchema.optional(),
  minRating: z.coerce.number().finite().min(0).max(5).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).max(3000).default(0),
});

// =============================================================================
// Cart Schemas
// =============================================================================

export const addCartItemSchema = z
  .object({
    dishId: dishIdSchema,
    quantity: z.number().int().min(1).max(MAX_ITEM_QUANTITY).default(1),
    notes: z.string().trim().max(240).optional(),
  })
  .strict();

export const updateCartItemSchema = z
  .object({
    quantity: z.number().int().min(0).max(MAX_ITEM_QUANTITY),
    notes: z.string().trim().max(240).nullable().optional(),
  })
  .strict();

export const setCartAddressSchema = z
  .object({
    addressId: uuidSchema,
  })
  .strict();

// =============================================================================
// Order & Confirmation Schemas
// =============================================================================

export const previewOrderSchema = z
  .object({
    addressId: uuidSchema.optional(),
    statedAllergens: z.array(z.string().trim().min(1).max(60)).optional(),
    maxBudget: z.number().int().positive().max(100000).optional(),
  })
  .strict();

export const acknowledgeHighValueSchema = z
  .object({
    confirmationId: z.string().trim().min(10).max(160),
    acknowledged: z.literal(true),
  })
  .strict();

export const placeOrderSchema = z
  .object({
    confirmationId: z.string().trim().min(10).max(160),
    highValueApproved: z.boolean().optional(),
  })
  .strict();

export const cancelOrderSchema = z
  .object({
    reason: z.string().trim().min(1).max(300).optional(),
  })
  .strict();

export const listOrdersQuerySchema = z.object({
  status: orderStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

// =============================================================================
// Conversation & Genie Agent Schemas
// =============================================================================

export const createConversationSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export const sendMessageSchema = z
  .object({
    content: z.string().trim().min(1).max(4000),
    stream: z.boolean().optional(),
  })
  .strict();


