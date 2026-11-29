/**
 * Workout programs. Time programs use timed phases with cadence and effort
 * targets. Distance programs use segments with displayed resistance targets
 * (with a one-level tolerance) and no cadence/focus suggestions. Pure data and
 * helpers — the player lives in the web app.
 */

export type PhaseKind = 'warmup' | 'interval' | 'recovery' | 'cooldown';
export type ProgramMetric = 'time' | 'distance';

interface WorkoutPhaseBase {
  id: string;
  title: string;
  kind: PhaseKind;
}

export interface TimeWorkoutPhase extends WorkoutPhaseBase {
  durationSec: number;
  /** Target cadence range in rpm. */
  rpm: [number, number];
  /** The upper bound is open-ended (e.g. "110+"). */
  rpmOpenMax?: boolean;
  /** Target effort on the 1–10 scale. Point targets use a ±0.5 band. */
  effort: [number, number];
  focus: string;
}

export interface DistanceWorkoutPhase extends WorkoutPhaseBase {
  distanceM: number;
  /** Displayed resistance target; the reported level may be ±1. */
  resistance: number;
}

export type WorkoutPhase = TimeWorkoutPhase | DistanceWorkoutPhase;

interface WorkoutProgramBase {
  id: string;
  name: string;
  description: string;
}

export interface TimeWorkoutProgram extends WorkoutProgramBase {
  metric: 'time';
  phases: TimeWorkoutPhase[];
}

export interface DistanceWorkoutProgram extends WorkoutProgramBase {
  metric: 'distance';
  phases: DistanceWorkoutPhase[];
}

export type WorkoutProgram = TimeWorkoutProgram | DistanceWorkoutProgram;

export const CADENCE_HIIT: TimeWorkoutProgram = {
  id: 'cadence-hiit-10',
  name: 'Cadence HIIT',
  description:
    '10-minute alternating cadence HIIT: four high-intensity intervals with a quick warm-up and cool-down.',
  metric: 'time',
  phases: [
    {
      id: 'warmup',
      title: 'Warm-Up',
      kind: 'warmup',
      durationSec: 120,
      rpm: [80, 90],
      effort: [3, 4],
      focus: 'Gradually spin legs up to wake up joints and muscles',
    },
    {
      id: 'interval-1',
      title: 'Interval 1 · Climb',
      kind: 'interval',
      durationSec: 60,
      rpm: [65, 75],
      effort: [8, 8],
      focus: 'Strong, controlled downward and upward pedal strokes',
    },
    {
      id: 'recovery-1',
      title: 'Recovery 1',
      kind: 'recovery',
      durationSec: 60,
      rpm: [90, 100],
      effort: [4, 4],
      focus: 'Fast, easy spin to clear muscle burn',
    },
    {
      id: 'interval-2',
      title: 'Interval 2 · Climb',
      kind: 'interval',
      durationSec: 60,
      rpm: [65, 75],
      effort: [8.5, 8.5],
      focus: 'Keep upper body still; drive power from your hips and glutes',
    },
    {
      id: 'recovery-2',
      title: 'Recovery 2',
      kind: 'recovery',
      durationSec: 60,
      rpm: [90, 100],
      effort: [4, 4],
      focus: 'Deep breathing; relax shoulders and grip',
    },
    {
      id: 'interval-3',
      title: 'Interval 3 · Power',
      kind: 'interval',
      durationSec: 60,
      rpm: [75, 85],
      effort: [9, 9],
      focus: 'Push peak wattage by blending speed and heavy tension',
    },
    {
      id: 'recovery-3',
      title: 'Recovery 3',
      kind: 'recovery',
      durationSec: 60,
      rpm: [90, 100],
      effort: [4, 4],
      focus: 'Quick leg turnover with minimal tension',
    },
    {
      id: 'interval-4',
      title: 'Interval 4 · Sprint',
      kind: 'interval',
      durationSec: 60,
      rpm: [100, 110],
      rpmOpenMax: true,
      effort: [9.5, 9.5],
      focus: 'Max-effort fast legs without bouncing in the saddle',
    },
    {
      id: 'cooldown',
      title: 'Cool-Down',
      kind: 'cooldown',
      durationSec: 60,
      rpm: [65, 75],
      effort: [2, 2],
      focus: 'Slow spin to bring heart rate and breathing down',
    },
  ],
};

/**
 * A 3 km distance time trial. Distance advances while the reported resistance
 * is within ±1 of the segment target; the final 200 m before a new segment is
 * free for adjusting. No cadence or focus suggestions.
 */
export const NEON_FLOW: DistanceWorkoutProgram = {
  id: 'neon-flow-30',
  name: 'Neon Flow',
  description:
    'A 3 km arcade time trial. Hold each resistance target to keep the distance moving; the last 200 m before a new segment is free for adjusting.',
  metric: 'distance',
  phases: [
    {
      id: 'segment-warmup',
      title: 'Warm-Up',
      kind: 'warmup',
      distanceM: 750,
      resistance: 30,
    },
    {
      id: 'segment-climb-1',
      title: 'First Climb',
      kind: 'interval',
      distanceM: 800,
      resistance: 45,
    },
    {
      id: 'segment-power',
      title: 'Power Push',
      kind: 'interval',
      distanceM: 750,
      resistance: 50,
    },
    {
      id: 'segment-cooldown',
      title: 'Cool-Down',
      kind: 'cooldown',
      distanceM: 700,
      resistance: 20,
    },
  ],
};

export const PROGRAMS: WorkoutProgram[] = [CADENCE_HIIT, NEON_FLOW];

export function isDistanceProgram(
  program: WorkoutProgram,
): program is DistanceWorkoutProgram {
  return program.metric === 'distance';
}

export function isDistancePhase(
  phase: WorkoutPhase,
): phase is DistanceWorkoutPhase {
  return 'distanceM' in phase;
}

/** A phase's native amount: seconds for time phases, metres for distance. */
export function phaseLength(phase: WorkoutPhase): number {
  return isDistancePhase(phase) ? phase.distanceM : phase.durationSec;
}

export function programDuration(program: TimeWorkoutProgram): number {
  return program.phases.reduce((total, phase) => total + phase.durationSec, 0);
}

export function programDistance(program: DistanceWorkoutProgram): number {
  return program.phases.reduce((total, phase) => total + phase.distanceM, 0);
}

/** Program total in its native unit. */
export function programLength(program: WorkoutProgram): number {
  return isDistanceProgram(program)
    ? programDistance(program)
    : programDuration(program);
}

export interface PhasePosition<P extends WorkoutPhase = WorkoutPhase> {
  index: number;
  phase: P;
  phaseElapsed: number;
  phaseRemaining: number;
  totalRemaining: number;
}

function positionAt<P extends WorkoutPhase>(
  phases: P[],
  progress: number,
  total: number,
  amount: (phase: P) => number,
): PhasePosition<P> | null {
  if (!Number.isFinite(progress) || progress < 0) return null;
  if (progress >= total) return null;

  let start = 0;
  for (let index = 0; index < phases.length; index += 1) {
    const phase = phases[index];
    const end = start + amount(phase);
    if (progress < end) {
      const phaseElapsed = progress - start;
      return {
        index,
        phase,
        phaseElapsed,
        phaseRemaining: amount(phase) - phaseElapsed,
        totalRemaining: total - progress,
      };
    }
    start = end;
  }

  return null;
}

/** Position within a time program; null once finished. */
export function phaseAt(
  program: TimeWorkoutProgram,
  elapsedSec: number,
): PhasePosition<TimeWorkoutPhase> | null {
  return positionAt(
    program.phases,
    elapsedSec,
    programDuration(program),
    (phase) => phase.durationSec,
  );
}

/** Position within a distance program; null once finished. */
export function phaseAtDistance(
  program: DistanceWorkoutProgram,
  distanceM: number,
): PhasePosition<DistanceWorkoutPhase> | null {
  return positionAt(
    program.phases,
    distanceM,
    programDistance(program),
    (phase) => phase.distanceM,
  );
}

/**
 * Resistance target range for timed phases in the bike's 0–100 scale
 * (effort ×10). A point effort (e.g. 8/10) gets a ±5 guidance window.
 */
export function resistanceBand(phase: TimeWorkoutPhase): [number, number] {
  const low = phase.effort[0] * 10;
  const high = phase.effort[1] * 10;
  if (low === high) {
    return [Math.max(0, low - 5), Math.min(100, high + 5)];
  }
  return [low, high];
}

/** Human-readable target: a timed band or one displayed distance-program value. */
export function formatResistanceTarget(phase: WorkoutPhase): string {
  if (isDistancePhase(phase)) return String(phase.resistance);
  const [low, high] = resistanceBand(phase);
  return low === high ? String(low) : `${low}–${high}`;
}

/** The real knob reports ±1 around its physical setting. */
export const DISTANCE_RESISTANCE_TOLERANCE = 1;

/** The final stretch before a new segment is unlocked so the rider can adjust. */
export const DISTANCE_FREE_WINDOW_M = 200;

/** Two-sided tolerance around a distance segment's displayed target. */
export function distanceResistanceBand(
  phase: DistanceWorkoutPhase,
): [number, number] {
  return [
    Math.max(0, phase.resistance - DISTANCE_RESISTANCE_TOLERANCE),
    Math.min(100, phase.resistance + DISTANCE_RESISTANCE_TOLERANCE),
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
export function rpmBand(phase: TimeWorkoutPhase, scaleMax = 130): [number, number] {
  return [phase.rpm[0], phase.rpmOpenMax ? scaleMax : phase.rpm[1]];
}

export type RangeStatus = 'below' | 'on' | 'above';

export function compareRange(value: number, min: number, max: number, openMax = false): RangeStatus {
  if (!Number.isFinite(value)) return 'below';
  if (value < min) return 'below';
  if (!openMax && value > max) return 'above';
  return 'on';
}

export function formatEffort(phase: TimeWorkoutPhase): string {
  const [min, max] = phase.effort;
  return min === max ? `${min}/10` : `${min}–${max}/10`;
}

export function formatRpm(phase: TimeWorkoutPhase): string {
  return `${phase.rpm[0]}–${phase.rpm[1]}${phase.rpmOpenMax ? '+' : ''} rpm`;
}
