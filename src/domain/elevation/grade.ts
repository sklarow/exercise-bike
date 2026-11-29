/**
 * Resistance-driven road grade.
 *
 * Resistance 40 is flat; each resistance level adds 0.15 percentage points of
 * grade (0 → −6%, 100 → +9%). Programs use the planned phase target; free
 * ride uses the live knob. The renderer turns this decimal grade into a
 * camera-relative elevation lift.
 */
import { GRADE_CONFIG } from '../../config/grade.config';
import { smoothstep } from '../../format/numeric';
import {
  isDistancePhase,
  resistanceBand,
  type WorkoutPhase,
} from '../workout';

export const GRADE_NEUTRAL_RESISTANCE = GRADE_CONFIG.neutralResistance;
export const GRADE_PER_RESISTANCE = GRADE_CONFIG.gradePerResistanceLevel;
export const GRADE_MIN = GRADE_CONFIG.minGrade;
export const GRADE_MAX = GRADE_CONFIG.maxGrade;
/** Full grade until this distance, then taper to zero for the far scene. */
export const ELEVATION_FADE_START = GRADE_CONFIG.elevationFadeStartM;
export const ELEVATION_FADE_END = GRADE_CONFIG.elevationFadeEndM;

/** Decimal grade (rise / run) for a 0–100 resistance reading. */
export function gradeFromResistance(resistance: number | undefined): number {
  if (resistance === undefined || !Number.isFinite(resistance)) return 0;
  const clamped = Math.min(100, Math.max(0, resistance));
  return (clamped - GRADE_NEUTRAL_RESISTANCE) * GRADE_PER_RESISTANCE;
}

/** Planned resistance target: exact for distance phases, band midpoint for time. */
export function programTargetResistance(phase: WorkoutPhase): number {
  if (isDistancePhase(phase)) return phase.resistance;
  const [low, high] = resistanceBand(phase);
  return (low + high) / 2;
}

/** Deterministic planned grade for a program phase. */
export function gradeForPhase(phase: WorkoutPhase): number {
  return gradeFromResistance(programTargetResistance(phase));
}

/** Signed shortest distance from the camera around the loop. */
export function shortestLoopDelta(
  routeZ: number,
  cameraZ: number,
  trackLength: number,
): number {
  if (!Number.isFinite(trackLength) || trackLength <= 0) return 0;
  const cycle =
    (((routeZ - cameraZ) % trackLength) + trackLength) % trackLength;
  return cycle > trackLength / 2 ? cycle - trackLength : cycle;
}

/**
 * Vertical lift for a point on the route. The camera is the pivot, so the
 * rider's current spot stays at base height; the road rises or falls ahead and
 * the lift fades out before the far side of the loop.
 */
export function elevationLiftAt(
  routeZ: number,
  cameraZ: number,
  grade: number,
  trackLength: number,
): number {
  if (!Number.isFinite(grade)) return 0;
  const delta = shortestLoopDelta(routeZ, cameraZ, trackLength);
  const fade = 1 - smoothstep(
    ELEVATION_FADE_START,
    ELEVATION_FADE_END,
    Math.abs(delta),
  );
  return grade * delta * fade;
}
