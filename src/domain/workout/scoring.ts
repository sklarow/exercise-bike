/**
 * Program score: 0–100 for how closely cadence and resistance tracked the
 * phase targets.
 *
 * Each scored active second contributes 50% cadence credit and 50% resistance
 * credit. Full credit applies inside the target band; outside it, credit fades
 * to zero over a fixed near-miss tolerance. The 30-second pre-ride adjustment
 * is outside the program clock, and the first 10 seconds of every phase are
 * skipped here as adjustment windows.
 */

import { WORKOUT_CONFIG } from '../../config/workout.config';
import {
  inTargetWindow,
  targetCredit,
  type TargetWindow,
} from '../../format/target-window';
import { phaseAt } from './phase';
import { resistanceBand } from './targets';
import type { TimeWorkoutPhase, TimeWorkoutProgram } from './types';

const SCORING = WORKOUT_CONFIG.scoring;

export const CADENCE_TOLERANCE_RPM: number = SCORING.cadenceToleranceRpm;
export const RESISTANCE_TOLERANCE: number = SCORING.resistanceTolerance;
export const PHASE_ADJUST_SECONDS: number = SCORING.phaseAdjustmentSeconds;

export interface ProgramScoreResult {
  /** Rounded 0–100 near-miss score. */
  score: number;
  /** Percentage of scored seconds with cadence strictly on target. */
  cadencePercent: number;
  /** Percentage of scored seconds with resistance strictly on target. */
  resistancePercent: number;
  samples: number;
}

export interface ScoreSample {
  credit: number;
  cadenceOnTarget: boolean;
  resistanceOnTarget: boolean;
}

function cadenceWindow(phase: TimeWorkoutPhase): TargetWindow {
  return {
    min: phase.rpm[0],
    max: phase.rpm[1],
    openMax: phase.rpmOpenMax === true,
  };
}

function resistanceWindow(phase: TimeWorkoutPhase): TargetWindow {
  const [min, max] = resistanceBand(phase);
  return { min, max };
}

export function cadenceOnTarget(phase: TimeWorkoutPhase, cadence: number): boolean {
  return inTargetWindow(cadence, cadenceWindow(phase));
}

export function resistanceOnTarget(phase: TimeWorkoutPhase, resistance: number): boolean {
  return inTargetWindow(resistance, resistanceWindow(phase));
}

export function cadenceCredit(phase: TimeWorkoutPhase, cadence: number): number {
  return targetCredit(cadence, cadenceWindow(phase), CADENCE_TOLERANCE_RPM);
}

export function resistanceCredit(phase: TimeWorkoutPhase, resistance: number): number {
  return targetCredit(
    resistance,
    resistanceWindow(phase),
    RESISTANCE_TOLERANCE,
  );
}

export function scoreSample(
  phase: TimeWorkoutPhase,
  cadence: number | undefined,
  resistance: number | undefined,
): ScoreSample {
  const safeCadence = cadence === undefined ? Number.NaN : cadence;
  const safeResistance = resistance === undefined ? Number.NaN : resistance;
  return {
    credit:
      cadenceCredit(phase, safeCadence) * SCORING.cadenceWeight +
      resistanceCredit(phase, safeResistance) * SCORING.resistanceWeight,
    cadenceOnTarget: cadenceOnTarget(phase, safeCadence),
    resistanceOnTarget: resistanceOnTarget(phase, safeResistance),
  };
}

/**
 * Accumulates one score sample per active program second. The caller decides
 * when seconds are active (running, not paused); this class only resolves the
 * phase for that elapsed time and skips its opening adjustment seconds.
 */
export class ProgramScorer {
  private totalCredit = 0;
  private samples = 0;
  private cadenceHits = 0;
  private resistanceHits = 0;

  constructor(
    private readonly program: TimeWorkoutProgram,
    private readonly adjustSeconds = PHASE_ADJUST_SECONDS,
  ) {}

  /** Returns whether the sample counted (adjustment windows are ignored). */
  sampleAt(
    elapsedSec: number,
    cadence: number | undefined,
    resistance: number | undefined,
  ): boolean {
    const position = phaseAt(this.program, elapsedSec);
    if (!position) return false;
    if (position.phaseElapsed < this.adjustSeconds) return false;

    const sample = scoreSample(position.phase, cadence, resistance);
    this.totalCredit += sample.credit;
    this.samples += 1;
    if (sample.cadenceOnTarget) this.cadenceHits += 1;
    if (sample.resistanceOnTarget) this.resistanceHits += 1;
    return true;
  }

  result(): ProgramScoreResult {
    if (this.samples === 0) {
      return { score: 0, cadencePercent: 0, resistancePercent: 0, samples: 0 };
    }

    return {
      score: Math.round((this.totalCredit / this.samples) * 100),
      cadencePercent: Math.round((this.cadenceHits / this.samples) * 100),
      resistancePercent: Math.round((this.resistanceHits / this.samples) * 100),
      samples: this.samples,
    };
  }
}
