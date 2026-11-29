import type { BikeState, IndoorBikeData } from './types';

function overlay<T extends object>(target: T, source: T): void {
  for (const [key, value] of Object.entries(source)) {
    if (value !== undefined) {
      (target as Record<string, unknown>)[key] = value;
    }
  }
}

/**
 * The Yesoul S3 alternates two packet shapes (speed+time, then
 * cadence+distance+power+energy). Neither is complete on its own, so keep the
 * most recent value seen for every field.
 */
export function mergeBikeState(
  previous: BikeState | undefined,
  next: IndoorBikeData,
  now: number = Date.now(),
): BikeState {
  const merged: BikeState = {
    ...(previous ?? {}),
    lastUpdate: now,
    packetCount: (previous?.packetCount ?? 0) + 1,
  };
  overlay(merged, next);
  return merged;
}
