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

export interface PhasePosition<P extends WorkoutPhase = WorkoutPhase> {
  index: number;
  phase: P;
  phaseElapsed: number;
  phaseRemaining: number;
  totalRemaining: number;
}
