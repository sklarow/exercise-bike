/**
 * Heart-rate training zones based on the simple max-heart-rate estimate
 * MHR = 220 - age. Shared by the dashboard profile and, later, the ride scene.
 */

/** Zone 1 light blue, 2 green, 3 yellow, 4 orange, 5 red. */
export const HEART_RATE_ZONE_COLORS = [
  '#5bc8ff',
  '#2fd66f',
  '#ffe14d',
  '#ff9a3d',
  '#ff4d4d',
] as const;

export const MIN_AGE = 10;
export const MAX_AGE = 100;

export function clampAge(age: number): number {
  if (!Number.isFinite(age)) return 35;
  return Math.min(MAX_AGE, Math.max(MIN_AGE, Math.round(age)));
}

/** MHR = 220 - age. */
export function maxHeartRate(age: number): number {
  return 220 - clampAge(age);
}

const ZONE_LOWER = [0.5, 0.6, 0.7, 0.8, 0.9];
const ZONE_UPPER = [0.6, 0.7, 0.8, 0.9, 1.0];

/**
 * Standard five-zone model at 50/60/70/80/90% of max heart rate.
 * Returns 1-5, or 0 when below zone 1.
 */
export function heartRateZone(bpm: number, maxHr: number): number {
  if (!Number.isFinite(bpm) || !Number.isFinite(maxHr) || maxHr <= 0) return 0;
  const ratio = bpm / maxHr;
  if (ratio < 0.5) return 0;
  if (ratio < 0.6) return 1;
  if (ratio < 0.7) return 2;
  if (ratio < 0.8) return 3;
  if (ratio < 0.9) return 4;
  return 5;
}

/** Inclusive bpm range for a zone. Zone 0 gives the below-zone-1 range. */
export function heartRateZoneRange(zone: number, maxHr: number): [number, number] {
  if (zone < 1 || zone > 5) return [0, Math.max(0, Math.round(maxHr * 0.5) - 1)];
  return [
    Math.round(maxHr * ZONE_LOWER[zone - 1]),
    Math.round(maxHr * ZONE_UPPER[zone - 1]) - 1,
  ];
}

export function zoneColor(zone: number): string {
  if (zone < 1 || zone > 5) return '#898781';
  return HEART_RATE_ZONE_COLORS[zone - 1];
}
