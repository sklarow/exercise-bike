/**
 * Compatibility shim: physiology lives in the domain module; the palette and
 * interpolation helpers remain presentation code until the theme bridge phase.
 */
import { heartRateIntensity } from './domain/metrics/heart-rate';
import { mixHex } from './format/color';

export * from './domain/metrics/heart-rate';
export { mixHex } from './format/color';

/** Zone 1 light blue, 2 green, 3 yellow, 4 orange, 5 red. */
export const HEART_RATE_ZONE_COLORS = [
  '#5bc8ff',
  '#2fd66f',
  '#ffe14d',
  '#ff9a3d',
  '#ff4d4d',
] as const;

export function zoneColor(zone: number): string {
  if (zone < 1 || zone > HEART_RATE_ZONE_COLORS.length) return '#898781';
  return HEART_RATE_ZONE_COLORS[zone - 1];
}

/** Continuous colour through the five zone colours, from 50% to 100% of MHR. */
export function heartRateZoneColor(bpm: number, maxHr: number): string {
  const position =
    heartRateIntensity(bpm, maxHr) * (HEART_RATE_ZONE_COLORS.length - 1);
  const low = Math.floor(position);
  const high = Math.min(HEART_RATE_ZONE_COLORS.length - 1, low + 1);
  return mixHex(
    HEART_RATE_ZONE_COLORS[low],
    HEART_RATE_ZONE_COLORS[high],
    position - low,
  );
}
