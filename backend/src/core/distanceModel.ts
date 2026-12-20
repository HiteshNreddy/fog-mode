import { getStationMetadata } from "../data/stationCodes.js";

const EARTH_RADIUS_KM = 6371;
const RAIL_TRACK_CIRCUITY_FACTOR = 1.18;
const CLEAR_SPEED_KMPH = 62;
const FOG_REDUCED_SPEED_KMPH = 46;

export interface LegDistanceOptions {
  readonly fogAffected?: boolean;
  readonly baseDwellMin?: number;
}

export interface LegDistanceMetrics {
  readonly originCode: string;
  readonly destinationCode: string;
  readonly straightLineKm: number;
  readonly railDistanceKm: number;
  readonly assumedSpeedKmph: number;
  readonly dwellMin: number;
  readonly estimatedTravelMin: number;
  readonly fogDelayEstimateMin: number;
  readonly distanceUncertaintyMin: number;
}

export interface DynamicTransferBufferInput {
  readonly basePlatformBufferMin: number;
  readonly transferStation: string;
  readonly leg1DistanceKm?: number;
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Computes great-circle distance in kilometers between two WGS84 coordinates.
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return roundTo(EARTH_RADIUS_KM * c, 1);
}

/**
 * Estimates rail distance, fog-adjusted speed, intermediate dwell time, expected
 * travel duration, fog delay contribution, and distance-sensitive uncertainty
 * between two known stations. Returns null if either station lacks coordinates.
 */
export function estimateLegMetrics(
  origin: string,
  destination: string,
  options: LegDistanceOptions = {}
): LegDistanceMetrics | null {
  const from = getStationMetadata(origin);
  const to = getStationMetadata(destination);
  if (!from || !to) {
    return null;
  }

  const fogAffected = options.fogAffected ?? true;
  const baseDwellMin = options.baseDwellMin ?? 4;

  const straightLineKm = haversineDistanceKm(from.lat, from.lng, to.lat, to.lng);
  const railDistanceKm = roundTo(straightLineKm * RAIL_TRACK_CIRCUITY_FACTOR, 1);
  const assumedSpeedKmph = fogAffected ? FOG_REDUCED_SPEED_KMPH : CLEAR_SPEED_KMPH;

  // Estimate intermediate halt dwell scaling roughly every 90 km of corridor length.
  const intermediateStops = Math.max(0, Math.floor(railDistanceKm / 90));
  const dwellMin = baseDwellMin + intermediateStops * 2;

  const clearRunMin = (railDistanceKm / CLEAR_SPEED_KMPH) * 60;
  const activeRunMin = (railDistanceKm / assumedSpeedKmph) * 60;
  const estimatedTravelMin = Math.round(activeRunMin + dwellMin);
  const fogDelayEstimateMin = Math.max(0, Math.round(activeRunMin - clearRunMin));

  // Longer corridors accumulate more schedule variance under winter fog telemetry.
  const distanceUncertaintyMin = Math.min(8, Math.floor(railDistanceKm / 120));

  return {
    originCode: from.code,
    destinationCode: to.code,
    straightLineKm,
    railDistanceKm,
    assumedSpeedKmph,
    dwellMin,
    estimatedTravelMin,
    fogDelayEstimateMin,
    distanceUncertaintyMin
  };
}

/**
 * Scales the transfer platform buffer based on major junction complexity and
 * incoming leg distance when the transfer station is in the local catalog.
 * Returns `basePlatformBufferMin` unchanged for unknown/fictional stations to
 * preserve backward compatibility with baseline unit tests.
 */
export function computeDynamicTransferBuffer(input: DynamicTransferBufferInput): number {
  const station = getStationMetadata(input.transferStation);
  if (!station) {
    return input.basePlatformBufferMin;
  }

  const junctionPenaltyMin = station.isMajorJunction ? 2 : 0;
  const distancePenaltyMin =
    input.leg1DistanceKm !== undefined && input.leg1DistanceKm > 0
      ? Math.min(4, Math.floor(input.leg1DistanceKm / 150))
      : 0;

  return input.basePlatformBufferMin + junctionPenaltyMin + distancePenaltyMin;
}
