import {
  isDistancePhase,
  resistanceBand,
  type TimeWorkoutPhase,
  type WorkoutPhase,
} from '../domain/workout';

/** Human-readable target: a timed band or one displayed distance-program value. */
export function formatResistanceTarget(phase: WorkoutPhase): string {
  if (isDistancePhase(phase)) return String(phase.resistance);
  const [low, high] = resistanceBand(phase);
  return low === high ? String(low) : `${low}–${high}`;
}

export function formatEffort(phase: TimeWorkoutPhase): string {
  const [min, max] = phase.effort;
  return min === max ? `${min}/10` : `${min}–${max}/10`;
}

export function formatRpm(phase: TimeWorkoutPhase): string {
  return `${phase.rpm[0]}–${phase.rpm[1]}${phase.rpmOpenMax ? '+' : ''} rpm`;
}
