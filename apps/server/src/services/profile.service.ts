import {
  ERROR_CODES,
  type AddressDto,
  type Allergen,
  type City,
  type CreateAddressRequest,
  type UpdateAddressRequest,
  type UpdateProfileRequest,
  type UserProfileDto,
} from '@twiggy/shared';
import { prisma } from '../db/client.js';
import { AppError } from '../errors/app-error.js';
import { normalizeAllergenList } from '../guardrails/dish-policy.js';
import { getCityCenterFromDataset } from './eta.service.js';

function mapAddress(addr: {
  id: string;
  label: string;
  line1: string;
  line2: string | null;
  city: string;
  pincode: string | null;
  lat: number;
  lng: number;
  isDefault: boolean;
  createdAt: Date;
}): AddressDto {
  return {
    id: addr.id,
    label: addr.label,
    line1: addr.line1,
    line2: addr.line2,
    city: addr.city,
    pincode: addr.pincode,
    lat: addr.lat,
    lng: addr.lng,
    isDefault: addr.isDefault,
    createdAt: addr.createdAt.toISOString(),
  };
}

export async function getUserProfile(userId: string): Promise<UserProfileDto> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      profile: true,
      addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] },
    },
  });

  if (!user) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found.');
  }

  const profile =
    user.profile ??
    (await prisma.userProfile.create({
      data: { userId: user.id, diet: 'nonveg', allergens: [], defaultCity: 'Bengaluru' },
    }));

  const addresses = user.addresses.map(mapAddress);
  const defaultAddress = addresses.find((a) => a.isDefault) ?? addresses[0] ?? null;

  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    phone: profile.phone,
    diet: profile.diet,
    allergens: profile.allergens as Allergen[],
    defaultCity: profile.defaultCity,
    spicePreference: profile.spicePreference,
    defaultBudget: profile.defaultBudget,
    defaultAddress,
    addresses,
  };
}

export async function updateUserProfile(
  userId: string,
  input: UpdateProfileRequest,
): Promise<UserProfileDto> {
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found.');
  }

  await prisma.$transaction(async (tx) => {
    if (input.name !== undefined) {
      await tx.user.update({ where: { id: userId }, data: { name: input.name } });
    }

    const defaultCity = input.defaultCity ?? input.city;
    const defaultBudget =
      input.defaultBudget !== undefined ? input.defaultBudget : input.budget;

    await tx.userProfile.upsert({
      where: { userId },
      create: {
        userId,
        diet: input.diet ?? 'nonveg',
        allergens: input.allergens ? normalizeAllergenList(input.allergens) : [],
        phone: input.phone ?? null,
        defaultCity: defaultCity ?? 'Bengaluru',
        spicePreference: input.spicePreference ?? null,
        defaultBudget: defaultBudget ?? null,
      },
      update: {
        ...(input.diet !== undefined ? { diet: input.diet } : {}),
        ...(input.allergens !== undefined
          ? { allergens: normalizeAllergenList(input.allergens) }
          : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(defaultCity !== undefined ? { defaultCity } : {}),
        ...(input.spicePreference !== undefined
          ? { spicePreference: input.spicePreference }
          : {}),
        ...(defaultBudget !== undefined ? { defaultBudget } : {}),
      },
    });
  });

  return getUserProfile(userId);
}

export async function listUserAddresses(userId: string): Promise<AddressDto[]> {
  const rows = await prisma.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
  });
  return rows.map(mapAddress);
}

export async function createUserAddress(
  userId: string,
  input: CreateAddressRequest,
): Promise<AddressDto> {
  const center = await getCityCenterFromDataset(input.city as City);
  const lat = input.lat ?? center.lat;
  const lng = input.lng ?? center.lng;

  const created = await prisma.$transaction(async (tx) => {
    const existingCount = await tx.address.count({ where: { userId } });
    const shouldBeDefault = input.isDefault === true || existingCount === 0;
    if (shouldBeDefault) {
      await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    }
    return tx.address.create({
      data: {
        userId,
        label: input.label,
        line1: input.line1,
        line2: input.line2 ?? null,
        city: input.city,
        pincode: input.pincode ?? null,
        lat,
        lng,
        isDefault: shouldBeDefault,
      },
    });
  });

  return mapAddress(created);
}

export async function updateUserAddress(
  userId: string,
  addressId: string,
  input: UpdateAddressRequest,
): Promise<AddressDto> {
  const existing = await prisma.address.findFirst({ where: { id: addressId, userId } });
  if (!existing) {
    throw new AppError(ERROR_CODES.ADDRESS_NOT_FOUND, 404, 'Address not found.');
  }

  const nextCity = (input.city ?? existing.city) as City;
  let lat = input.lat;
  let lng = input.lng;
  if (input.city && input.lat === undefined && input.lng === undefined) {
    const center = await getCityCenterFromDataset(nextCity);
    lat = center.lat;
    lng = center.lng;
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (input.isDefault === true) {
      await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    }
    return tx.address.update({
      where: { id: addressId },
      data: {
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.line1 !== undefined ? { line1: input.line1 } : {}),
        ...(input.line2 !== undefined ? { line2: input.line2 } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.pincode !== undefined ? { pincode: input.pincode } : {}),
        ...(lat !== undefined ? { lat } : {}),
        ...(lng !== undefined ? { lng } : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
      },
    });
  });

  return mapAddress(updated);
}

export async function deleteUserAddress(userId: string, addressId: string): Promise<void> {
  const existing = await prisma.address.findFirst({ where: { id: addressId, userId } });
  if (!existing) {
    throw new AppError(ERROR_CODES.ADDRESS_NOT_FOUND, 404, 'Address not found.');
  }

  await prisma.$transaction(async (tx) => {
    await tx.address.delete({ where: { id: addressId } });
    if (existing.isDefault) {
      const replacement = await tx.address.findFirst({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      });
      if (replacement) {
        await tx.address.update({ where: { id: replacement.id }, data: { isDefault: true } });
      }
    }
  });
}

export async function resolveDeliveryCoordsForUser(
  userId: string,
  override?: { lat?: number; lng?: number; city?: City },
): Promise<{ lat: number; lng: number } | null> {
  if (override?.lat !== undefined && override?.lng !== undefined) {
    return { lat: override.lat, lng: override.lng };
  }

  const addr = await prisma.address.findFirst({
    where: { userId },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
  });
  if (addr) {
    return { lat: addr.lat, lng: addr.lng };
  }

  const profile = await prisma.userProfile.findUnique({ where: { userId } });
  const city = (override?.city ?? profile?.defaultCity) as City | undefined;
  if (city) {
    return getCityCenterFromDataset(city);
  }
  return null;
}
