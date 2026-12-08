/**
 * Time-weighted averages for the current displayed ride session.
 *
 * Samples arrive with telemetry packets. The first sample only seeds the
 * window; later values are weighted by the time since the previous packet.
 * A long gap is skipped so a suspended tab or dropped connection cannot
 * smear stale values across the average. Heart-rate time only accumulates
 * while a heart-rate reading exists.
 */
export interface SessionAverageSample {
  cadence?: number;
  resistance?: number;
  heartRate?: number;
  speedKmh?: number;
  energyKcal?: number;
  power?: number;
}

import { TELEMETRY_CONFIG } from '../../config/telemetry.config';

export interface SessionAverageValues {
  cadence?: number;
  resistance?: number;
  heartRate?: number;
  speedKmh?: number;
  kcalPerHour?: number;
  power?: number;
}

const MAX_SAMPLE_GAP_MS = TELEMETRY_CONFIG.sessionAverageMaxGapMs;

function finite(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) ? value : undefined;
}

class TimeWeightedMean {
  private weightedTotal = 0;
  private timeMs = 0;

  add(value: number | undefined, dtMs: number): void {
    if (value === undefined || !Number.isFinite(value) || !(dtMs > 0)) return;
    this.weightedTotal += value * dtMs;
    this.timeMs += dtMs;
  }

  value(): number | undefined {
    return this.timeMs > 0 ? this.weightedTotal / this.timeMs : undefined;
  }

  reset(): void {
    this.weightedTotal = 0;
    this.timeMs = 0;
  }
}

export class SessionAverages {
  private readonly cadence = new TimeWeightedMean();
  private readonly resistance = new TimeWeightedMean();
  private readonly heartRate = new TimeWeightedMean();
  private readonly speed = new TimeWeightedMean();
  private readonly power = new TimeWeightedMean();
  private lastAt?: number;
  private previousEnergy?: number;
  private energyKcal = 0;
  private energyTimeMs = 0;

  sample(sample: SessionAverageSample, atMs: number): void {
    if (!Number.isFinite(atMs)) return;
    const energy = finite(sample.energyKcal);

    if (this.lastAt === undefined) {
      this.lastAt = atMs;
      this.previousEnergy = energy;
      return;
    }

    const dtMs = atMs - this.lastAt;
    this.lastAt = atMs;

    if (!(dtMs > 0) || dtMs > MAX_SAMPLE_GAP_MS) {
      if (energy !== undefined) this.previousEnergy = energy;
      return;
    }

    this.cadence.add(sample.cadence, dtMs);
    this.resistance.add(sample.resistance, dtMs);
    this.heartRate.add(sample.heartRate, dtMs);
    this.speed.add(sample.speedKmh, dtMs);
    this.power.add(sample.power, dtMs);

    if (
      energy !== undefined &&
      this.previousEnergy !== undefined &&
      energy >= this.previousEnergy
    ) {
      this.energyKcal += energy - this.previousEnergy;
      this.energyTimeMs += dtMs;
    }
    if (energy !== undefined) this.previousEnergy = energy;
  }

  value(): SessionAverageValues {
    return {
      cadence: this.cadence.value(),
      resistance: this.resistance.value(),
      heartRate: this.heartRate.value(),
      speedKmh: this.speed.value(),
      power: this.power.value(),
      kcalPerHour:
        this.energyTimeMs > 0
          ? this.energyKcal /
            (this.energyTimeMs / TELEMETRY_CONFIG.millisecondsPerHour)
          : undefined,
    };
  }

  reset(): void {
    this.cadence.reset();
    this.resistance.reset();
    this.heartRate.reset();
    this.speed.reset();
    this.power.reset();
    this.lastAt = undefined;
    this.previousEnergy = undefined;
    this.energyKcal = 0;
    this.energyTimeMs = 0;
  }
}
