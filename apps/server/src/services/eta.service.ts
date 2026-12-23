import { CITY_CENTROIDS, type City, type EtaEstimate } from '@twiggy/shared';
import { getEnv } from '../config/env.js';
import { prisma } from '../db/client.js';

const EARTH_RADIUS_KM = 6371;
const cityCenterCache = new Map<string, { lat: number; lng: number }>();

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Deterministic delivery ETA formula:
 *   adjustedRoadKm = haversineDistanceKm * roadFactor
 *   travelMinutes  = ceil((adjustedRoadKm / avgSpeedKmh) * 60)
 *   totalMinutes   = prepMinutes + travelMinutes + pickupBufferMinutes
 *
 * Always returned with isEstimate: true and human-readable estimate label.
 */
export function calculateEta(params: {
  prepMinutes: number;
  restaurantLat: number;
  restaurantLng: number;
  deliveryLat: number;
  deliveryLng: number;
  roadFactor?: number;
  avgSpeedKmh?: number;
  pickupBufferMinutes?: number;
}): EtaEstimate {
  const env = getEnv();
  const roadFactor = params.roadFactor ?? env.ETA_ROAD_FACTOR;
  const avgSpeedKmh = params.avgSpeedKmh ?? env.ETA_AVG_SPEED_KMH;
  const pickupBufferMinutes = params.pickupBufferMinutes ?? env.ETA_PICKUP_BUFFER_MIN;

  const straightLineKm = haversineDistanceKm(
    params.restaurantLat,
    params.restaurantLng,
    params.deliveryLat,
    params.deliveryLng,
  );
  const adjustedRoadKm = straightLineKm * roadFactor;
  const travelMinutes = Math.max(0, Math.ceil((adjustedRoadKm / avgSpeedKmh) * 60));
  const prepMinutes = Math.max(0, Math.round(params.prepMinutes));
  const totalMinutes = prepMinutes + travelMinutes + pickupBufferMinutes;

  return {
    prepMinutes,
    travelMinutes,
    pickupBufferMinutes,
    totalMinutes,
    distanceKm: Number(adjustedRoadKm.toFixed(2)),
    isEstimate: true,
    label: `~${totalMinutes} mins (est.)`,
  };
}

/**
 * Deterministic city-centre coordinate computed as the mean lat/lng of all seeded
 * restaurants in that city (falls back to static centroid only if DB city has 0 rows).
 */
export async function getCityCenterFromDataset(city: City): Promise<{ lat: number; lng: number }> {
  const cached = cityCenterCache.get(city);
  if (cached) {
    return cached;
  }

  const agg = await prisma.restaurant.aggregate({
    where: { city },
    _avg: { lat: true, lng: true },
    _count: { id: true },
  });

  if (agg._count.id > 0 && agg._avg.lat !== null && agg._avg.lng !== null) {
    const center = {
      lat: Number(agg._avg.lat.toFixed(5)),
      lng: Number(agg._avg.lng.toFixed(5)),
    };
    cityCenterCache.set(city, center);
    return center;
  }

  return CITY_CENTROIDS[city];
}
