/**
 * Heart-rate physiology. Presentation colors are intentionally not part of the
 * domain module; the theme layer owns palettes.
 */
import { HEART_RATE_CONFIG } from '../../config/heart-rate.config';

export const MIN_AGE = HEART_RATE_CONFIG.minAge;
export const MAX_AGE = HEART_RATE_CONFIG.maxAge;

export function clampAge(age: number): number {
  if (!Number.isFinite(age)) return HEART_RATE_CONFIG.defaultAge;
  return Math.min(MAX_AGE, Math.max(MIN_AGE, Math.round(age)));
}

/** MHR = 220 - age. */
export function maxHeartRate(age: number): number {
  return HEART_RATE_CONFIG.maxHeartRateBase - clampAge(age);
}

const ZONE_LOWER = HEART_RATE_CONFIG.zoneThresholds;
const ZONE_UPPER = [...ZONE_LOWER.slice(1), 1];

/**
 * Standard five-zone model at 50/60/70/80/90% of max heart rate.
 * Returns 1-5, or 0 when below zone 1.
 */
export function heartRateZone(bpm: number, maxHr: number): number {
  if (!Number.isFinite(bpm) || !Number.isFinite(maxHr) || maxHr <= 0) return 0;
  const ratio = bpm / maxHr;
  for (let index = ZONE_LOWER.length - 1; index >= 0; index -= 1) {
    if (ratio >= ZONE_LOWER[index]) return index + 1;
  }
  return 0;
}

/** Inclusive bpm range for a zone. Zone 0 gives the below-zone-1 range. */
export function heartRateZoneRange(
  zone: number,
  maxHr: number,
): [number, number] {
  if (zone < 1 || zone > ZONE_LOWER.length) {
    return [0, Math.max(0, Math.round(maxHr * ZONE_LOWER[0]) - 1)];
  }
  return [
    Math.round(maxHr * ZONE_LOWER[zone - 1]),
    Math.round(maxHr * ZONE_UPPER[zone - 1]) - 1,
  ];
}

/** 0 at 50% of max HR, 1 at 100%. Used for colour and pulse intensity. */
export function heartRateIntensity(bpm: number, maxHr: number): number {
  if (!Number.isFinite(bpm) || !Number.isFinite(maxHr) || maxHr <= 0) return 0;
  const floor = HEART_RATE_CONFIG.intensityFloor;
  return Math.min(1, Math.max(0, (bpm / maxHr - floor) / (1 - floor)));
}
