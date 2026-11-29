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

import {
  phaseAt,
  resistanceBand,
  type TimeWorkoutPhase,
  type TimeWorkoutProgram,
} from './program';

export const CADENCE_TOLERANCE_RPM = 10;
export const RESISTANCE_TOLERANCE = 10;
export const PHASE_ADJUST_SECONDS = 10;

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

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function cadenceOnTarget(phase: TimeWorkoutPhase, cadence: number): boolean {
  if (!Number.isFinite(cadence)) return false;
  const [min, max] = phase.rpm;
  if (cadence < min) return false;
  return phase.rpmOpenMax === true || cadence <= max;
}

export function resistanceOnTarget(phase: TimeWorkoutPhase, resistance: number): boolean {
  if (!Number.isFinite(resistance)) return false;
  const [min, max] = resistanceBand(phase);
  return resistance >= min && resistance <= max;
}

export function cadenceCredit(phase: TimeWorkoutPhase, cadence: number): number {
  if (!Number.isFinite(cadence)) return 0;
  const [min, max] = phase.rpm;
  if (cadence < min) return clamp01(1 - (min - cadence) / CADENCE_TOLERANCE_RPM);
  if (phase.rpmOpenMax === true || cadence <= max) return 1;
  return clamp01(1 - (cadence - max) / CADENCE_TOLERANCE_RPM);
}

export function resistanceCredit(phase: TimeWorkoutPhase, resistance: number): number {
  if (!Number.isFinite(resistance)) return 0;
  const [min, max] = resistanceBand(phase);
  if (resistance >= min && resistance <= max) return 1;
  const distance = resistance < min ? min - resistance : resistance - max;
  return clamp01(1 - distance / RESISTANCE_TOLERANCE);
}

export function scoreSample(
  phase: TimeWorkoutPhase,
  cadence: number | undefined,
  resistance: number | undefined,
): ScoreSample {
  const safeCadence = cadence === undefined ? Number.NaN : cadence;
  const safeResistance = resistance === undefined ? Number.NaN : resistance;
  return {
    credit: (cadenceCredit(phase, safeCadence) + resistanceCredit(phase, safeResistance)) / 2,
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
