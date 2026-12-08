import { MOVE_POINTS_CONFIG } from '../../config/move-points.config';
import { clamp, clamp01 } from '../../format/numeric';
import type { MoveIntensity, MoveIntensityInput } from './types';

const INTENSITY = MOVE_POINTS_CONFIG.intensity;

function finite(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value);
}

export function powerFactor(
  watts: number | undefined,
  moderateWatts: number,
): number | undefined {
  if (!finite(watts)) return undefined;
  const baseline = finite(moderateWatts) && moderateWatts > 0
    ? moderateWatts
    : MOVE_POINTS_CONFIG.fallbackModerateWatts;
  return Math.max(0, watts) / baseline;
}

export function heartRateReserveFactor(
  bpm: number | undefined,
  restingHr: number,
  maxHr: number,
): number | undefined {
  if (!finite(bpm) || !finite(restingHr) || !finite(maxHr)) return undefined;
  if (maxHr <= restingHr) return undefined;
  const hrr = clamp01((bpm - restingHr) / (maxHr - restingHr));
  return 0.4 + 1.2 * hrr;
}

/** Pedaling or meaningful watts; idle/paused coasting does not qualify. */
export function hasActiveEffort(input: MoveIntensityInput): boolean {
  const activity = input.activity ?? 'riding';
  if (activity === 'idle') return false;
  const cadenceActive =
    finite(input.cadenceRpm) &&
    input.cadenceRpm > MOVE_POINTS_CONFIG.activeCadenceRpm;
  const wattsActive =
    finite(input.watts) && input.watts >= MOVE_POINTS_CONFIG.coastWatts;
  // BPM-only riders have no other proof of effort; activity still gates idle.
  const bpmActive = finite(input.bpm) && input.bpm > 0;
  return cadenceActive || wattsActive || bpmActive;
}

/**
 * Profile-aware intensity. Both sensors share 50/50; single-sensor paths use
 * their own cap; cadence-only falls back to a light/steady spin.
 */
export function moveIntensity(input: MoveIntensityInput): MoveIntensity {
  if (input.paused === true) return { intensity: 0, source: 'paused' };
  if (!hasActiveEffort(input)) return { intensity: 0, source: 'inactive' };

  const coasting =
    finite(input.watts) &&
    input.watts < MOVE_POINTS_CONFIG.coastWatts &&
    (!finite(input.cadenceRpm) ||
      input.cadenceRpm < MOVE_POINTS_CONFIG.coastCadenceRpm);
  if (coasting) return { intensity: 0, source: 'coast' };

  const p = powerFactor(input.watts, input.moderateWatts);
  const h = heartRateReserveFactor(input.bpm, input.restingHr, input.maxHr);
  if (p !== undefined && h !== undefined) {
    return {
      intensity: clamp(0.5 * p + 0.5 * h, INTENSITY.min, INTENSITY.max),
      source: 'both',
    };
  }
  if (h !== undefined) {
    return {
      intensity: clamp(h, INTENSITY.min, INTENSITY.bpmOnlyMax),
      source: 'bpm',
    };
  }
  if (p !== undefined) {
    return {
      intensity: clamp(p, INTENSITY.min, INTENSITY.max),
      source: 'watts',
    };
  }
  const cadence = finite(input.cadenceRpm) ? input.cadenceRpm : 0;
  return {
    intensity:
      cadence >= MOVE_POINTS_CONFIG.lightSpinCadenceRpm
        ? INTENSITY.fallbackSteady
        : INTENSITY.fallbackLight,
    source: 'cadence',
  };
}

export function movePointsForSeconds(
  intensity: number,
  seconds: number,
): number {
  if (
    !Number.isFinite(intensity) ||
    !Number.isFinite(seconds) ||
    intensity <= 0 ||
    seconds <= 0
  ) {
    return 0;
  }
  return (MOVE_POINTS_CONFIG.baseRate / 60) * seconds * intensity;
}
