/**
 * Workout programs: time-based phases that suggest a cadence range and a
 * resistance/effort target. Pure data and helpers — the player lives in the
 * web app.
 */

export type PhaseKind = 'warmup' | 'interval' | 'recovery' | 'cooldown';

export interface WorkoutPhase {
  id: string;
  title: string;
  kind: PhaseKind;
  durationSec: number;
  /** Target cadence range in rpm. */
  rpm: [number, number];
  /** The upper bound is open-ended (e.g. "110+"). */
  rpmOpenMax?: boolean;
  /** Target effort on the 1–10 scale. Point targets use a ±0.5 band. */
  effort: [number, number];
  focus: string;
}

export interface WorkoutProgram {
  id: string;
  name: string;
  description: string;
  phases: WorkoutPhase[];
}

export const CADENCE_HIIT: WorkoutProgram = {
  id: 'cadence-hiit-10',
  name: 'Cadence HIIT',
  description:
    '10-minute alternating cadence HIIT: four high-intensity intervals with a quick warm-up and cool-down.',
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

export const PROGRAMS: WorkoutProgram[] = [CADENCE_HIIT];

export function programDuration(program: WorkoutProgram): number {
  return program.phases.reduce((total, phase) => total + phase.durationSec, 0);
}

export interface PhasePosition {
  index: number;
  phase: WorkoutPhase;
  phaseElapsed: number;
  phaseRemaining: number;
  totalRemaining: number;
}

/** Position within the program for an active elapsed time; null once finished. */
export function phaseAt(program: WorkoutProgram, elapsedSec: number): PhasePosition | null {
  if (!Number.isFinite(elapsedSec) || elapsedSec < 0) return null;

  const total = programDuration(program);
  if (elapsedSec >= total) return null;

  let start = 0;
  for (let index = 0; index < program.phases.length; index += 1) {
    const phase = program.phases[index];
    const end = start + phase.durationSec;
    if (elapsedSec < end) {
      const phaseElapsed = elapsedSec - start;
      return {
        index,
        phase,
        phaseElapsed,
        phaseRemaining: phase.durationSec - phaseElapsed,
        totalRemaining: total - elapsedSec,
      };
    }
    start = end;
  }

  return null;
}

/**
 * Resistance target in the bike's 0–100 scale (effort ×10). A point effort
 * (e.g. 8/10) gets a ±5 band so the guidance has a target window.
 */
export function resistanceBand(phase: WorkoutPhase): [number, number] {
  const low = phase.effort[0] * 10;
  const high = phase.effort[1] * 10;
  if (low === high) {
    return [Math.max(0, low - 5), Math.min(100, high + 5)];
  }
  return [low, high];
}

/** Cadence band for the UI; an open max extends to the scale's end. */
export function rpmBand(phase: WorkoutPhase, scaleMax = 130): [number, number] {
  return [phase.rpm[0], phase.rpmOpenMax ? scaleMax : phase.rpm[1]];
}

export type RangeStatus = 'below' | 'on' | 'above';

export function compareRange(value: number, min: number, max: number, openMax = false): RangeStatus {
  if (!Number.isFinite(value)) return 'below';
  if (value < min) return 'below';
  if (!openMax && value > max) return 'above';
  return 'on';
}

export function formatEffort(phase: WorkoutPhase): string {
  const [min, max] = phase.effort;
  return min === max ? `${min}/10` : `${min}–${max}/10`;
}

export function formatRpm(phase: WorkoutPhase): string {
  return `${phase.rpm[0]}–${phase.rpm[1]}${phase.rpmOpenMax ? '+' : ''} rpm`;
}
