import {
  RESISTANCE_SCALE,
  WORKOUT_CONFIG,
} from '../../config/workout.config';
import type {
  DistanceWorkoutPhase,
  TimeWorkoutPhase,
} from './types';

/**
 * Resistance target range for timed phases in the bike's 0–100 scale
 * (effort ×10). A point effort (e.g. 8/10) gets a ±5 guidance window.
 */
export function resistanceBand(phase: TimeWorkoutPhase): [number, number] {
  const low = phase.effort[0] * WORKOUT_CONFIG.effortToResistanceScale;
  const high = phase.effort[1] * WORKOUT_CONFIG.effortToResistanceScale;
  if (low === high) {
    return [
      Math.max(
        RESISTANCE_SCALE.min,
        low - WORKOUT_CONFIG.pointEffortResistanceHalfWidth,
      ),
      Math.min(
        RESISTANCE_SCALE.max,
        high + WORKOUT_CONFIG.pointEffortResistanceHalfWidth,
      ),
    ];
  }
  return [low, high];
}

/** The real knob reports ±1 around its physical setting. */
export const DISTANCE_RESISTANCE_TOLERANCE =
  WORKOUT_CONFIG.distanceResistanceTolerance;

/** The final stretch before a new segment is unlocked so the rider can adjust. */
export const DISTANCE_FREE_WINDOW_M = WORKOUT_CONFIG.distanceFreeWindowM;

/** Two-sided tolerance around a distance segment's displayed target. */
export function distanceResistanceBand(
  phase: DistanceWorkoutPhase,
): [number, number] {
  return [
    Math.max(
      RESISTANCE_SCALE.min,
      phase.resistance - DISTANCE_RESISTANCE_TOLERANCE,
    ),
    Math.min(
      RESISTANCE_SCALE.max,
      phase.resistance + DISTANCE_RESISTANCE_TOLERANCE,
    ),
  ];
}

/** Lock gate for distance programs; the rounded level may be ±1. */
export function distanceResistanceOnTarget(
  phase: DistanceWorkoutPhase,
  resistance: number | undefined,
): boolean {
  if (resistance === undefined || !Number.isFinite(resistance)) return false;
  const [low, high] = distanceResistanceBand(phase);
  return Math.round(resistance) >= low && Math.round(resistance) <= high;
}

/** Cadence band for timed phases; an open max extends to the scale's end. */
export function rpmBand(
  phase: TimeWorkoutPhase,
  scaleMax = WORKOUT_CONFIG.cadenceScaleMaxRpm,
): [number, number] {
  return [phase.rpm[0], phase.rpmOpenMax ? scaleMax : phase.rpm[1]];
}
