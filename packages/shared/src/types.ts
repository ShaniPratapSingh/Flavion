import type { z } from 'zod';
import type {
  addCartItemSchema,
  allergenSchema,
  citySchema,
  createAddressSchema,
  cuisineSchema,
  datasetDishSchema,
  datasetRestaurantSchema,
  dietSchema,
  evalTokenRequestSchema,
  evalTokenResponseSchema,
  healthResponseSchema,
  loginRequestSchema,
  orderStatusSchema,
  registerRequestSchema,
  updateAddressSchema,
  updateCartItemSchema,
  updateProfileSchema,
  vegTypeSchema,
} from './schemas.js';

export type City = z.infer<typeof citySchema>;
export type Cuisine = z.infer<typeof cuisineSchema>;
export type DietType = z.infer<typeof dietSchema>;
export type VegType = z.infer<typeof vegTypeSchema>;
export type Allergen = z.infer<typeof allergenSchema>;
export type OrderStatus = z.infer<typeof orderStatusSchema>;

export type DatasetRestaurant = z.infer<typeof datasetRestaurantSchema>;
export type DatasetDish = z.infer<typeof datasetDishSchema>;
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type EvalTokenRequest = z.infer<typeof evalTokenRequestSchema>;
export type EvalTokenResponse = z.infer<typeof evalTokenResponseSchema>;
export type UpdateProfileRequest = z.infer<typeof updateProfileSchema>;
export type CreateAddressRequest = z.infer<typeof createAddressSchema>;
export type UpdateAddressRequest = z.infer<typeof updateAddressSchema>;
export type AddCartItemRequest = z.infer<typeof addCartItemSchema>;
export type UpdateCartItemRequest = z.infer<typeof updateCartItemSchema>;

export interface EtaEstimate {
  prepMinutes: number;
  travelMinutes: number;
  pickupBufferMinutes: number;
  totalMinutes: number;
  distanceKm: number;
  isEstimate: true;
  label: string;
}

export interface RestaurantDto {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  _securityNote: string;
  lat: number;
  lng: number;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
  eta?: EtaEstimate;
}

export interface DishDto {
  id: string;
  restaurantId: string;
  restaurantName?: string;
  restaurantCity?: string;
  restaurantCuisine?: string;
  restaurantIsOpen?: boolean;
  name: string;
  vegType: VegType;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: Allergen[];
  price: number;
  prepMinutes: number;
  rating: number;
  eta?: EtaEstimate;
  compatibility?: {
    allowed: boolean;
    reasons: string[];
  };
}

export interface AddressDto {
  id: string;
  label: string;
  line1: string;
  line2: string | null;
  city: string;
  pincode: string | null;
  lat: number;
  lng: number;
  isDefault: boolean;
  createdAt: string;
}

export interface UserProfileDto {
  userId: string;
  email: string;
  name: string;
  phone: string | null;
  diet: DietType;
  allergens: Allergen[];
  defaultCity: string;
  spicePreference: number | null;
  defaultBudget: number | null;
  defaultAddress: AddressDto | null;
  addresses: AddressDto[];
}

export interface CartItemDto {
  id: string;
  dishId: string;
  dishName: string;
  vegType: VegType;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: Allergen[];
  prepMinutes: number;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  notes: string | null;
}

export interface CartDto {
  id: string;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    isOpen: boolean;
    rating: number;
    lat: number;
    lng: number;
  } | null;
  address: AddressDto | null;
  items: CartItemDto[];
  itemCount: number;
  currency: 'INR';
  subtotal: number;
  deliveryFee: number;
  tax: number;
  total: number;
  eta: EtaEstimate | null;
  requiresHighValueApproval: boolean;
  updatedAt: string;
}
