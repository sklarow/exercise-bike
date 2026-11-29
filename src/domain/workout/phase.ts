import type {
  DistanceWorkoutPhase,
  DistanceWorkoutProgram,
  PhasePosition,
  TimeWorkoutPhase,
  TimeWorkoutProgram,
  WorkoutPhase,
  WorkoutProgram,
} from './types';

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
