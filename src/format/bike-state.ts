import type { BikeState } from '../domain/telemetry/types';
import { formatDuration } from './duration';

function pad(value: number | undefined, width: number, digits = 0): string {
  if (value === undefined || Number.isNaN(value)) return '-'.padStart(width);
  return value.toFixed(digits).padStart(width);
}

export function formatBikeState(state: BikeState): string {
  return [
    `${pad(state.instantaneousSpeed, 6, 2)} km/h`,
    `${pad(state.instantaneousCadence, 4)} rpm`,
    `${pad(state.instantaneousPower, 5)} W`,
    `${pad(state.totalDistance, 6)} m`,
    `${pad(state.totalEnergy, 4)} kcal`,
    `res ${pad(state.resistanceLevel, 3)}`,
    `t ${formatDuration(state.elapsedTime)}`,
  ].join('  ');
}
