/**
 * Display-session telemetry:
 * - detector for device counter rollover,
 * - rolling cadence/speed smoothing,
 * - time-weighted session averages,
 * - offsets that make elapsed/distance/energy relative to a reset point.
 *
 * It is platform-free and receives time from the injected Clock.
 */
import { TELEMETRY_CONFIG } from '../config/telemetry.config';
import { RollingAverage } from '../domain/metrics/rolling-average';
import {
  SessionAverages,
  type SessionAverageValues,
} from '../domain/metrics/session-averages';
import type { BikeState } from '../domain/telemetry/types';
import type { Clock } from '../ports/clock';

export interface SessionSnapshot {
  bike: BikeState;
  averages: SessionAverageValues;
}

interface Offsets {
  elapsed: number;
  distance: number;
  energy: number;
}

function sessionValue(
  value: number | undefined,
  offset: number,
): number | undefined {
  if (value === undefined) return undefined;
  return Math.max(0, value - offset);
}

export class SessionTracker {
  private offsets: Offsets = { elapsed: 0, distance: 0, energy: 0 };
  private lastRawCounters: Offsets = { elapsed: 0, distance: 0, energy: 0 };
  private readonly cadenceAverage = new RollingAverage(
    TELEMETRY_CONFIG.rollingAverageWindowMs,
  );
  private readonly speedAverage = new RollingAverage(
    TELEMETRY_CONFIG.rollingAverageWindowMs,
  );
  private readonly sessionAverages = new SessionAverages();

  constructor(private readonly clock: Clock) {}

  /** Fold a new raw telemetry state into the rolling and session averages. */
  ingest(raw: BikeState): SessionSnapshot {
    const now = this.clock.now();
    if (raw.instantaneousCadence !== undefined) {
      this.cadenceAverage.push(raw.instantaneousCadence, now);
    }
    if (raw.instantaneousSpeed !== undefined) {
      this.speedAverage.push(raw.instantaneousSpeed, now);
    }
    return this.sample(raw);
  }

  /** Re-sample the existing raw state (for status/activity updates). */
  refresh(raw: BikeState): SessionSnapshot {
    return this.sample(raw);
  }

  /**
   * Start a new display session. Keeps the elapsed offset when asked to reset
   * only distance/energy, matching the ride reset button.
   */
  resetStats(
    raw: BikeState | undefined,
    includeElapsed = false,
  ): SessionSnapshot | undefined {
    this.offsets = {
      elapsed: includeElapsed
        ? (raw?.elapsedTime ?? 0)
        : this.offsets.elapsed,
      distance: raw?.totalDistance ?? 0,
      energy: raw?.totalEnergy ?? 0,
    };
    this.sessionAverages.reset();
    return raw ? this.refresh(raw) : undefined;
  }

  /** Forget offsets, rollover counters, and averages between connections. */
  clear(): void {
    this.offsets = { elapsed: 0, distance: 0, energy: 0 };
    this.lastRawCounters = { elapsed: 0, distance: 0, energy: 0 };
    this.sessionAverages.reset();
  }

  /** Drop smoothing history when a telemetry source disconnects. */
  resetAverages(): void {
    this.cadenceAverage.reset();
    this.speedAverage.reset();
  }

  private sample(raw: BikeState): SessionSnapshot {
    this.noteRawCounters(raw);
    const bike = this.sessionBike(raw);
    this.sessionAverages.sample(
      {
        cadence: bike.instantaneousCadence,
        resistance: bike.resistanceLevel,
        heartRate: bike.heartRate,
        speedKmh: bike.instantaneousSpeed,
        energyKcal: bike.totalEnergy,
      },
      this.clock.now(),
    );
    return { bike, averages: this.sessionAverages.value() };
  }

  private noteRawCounters(raw: BikeState): void {
    if (raw.elapsedTime !== undefined) {
      if (raw.elapsedTime < this.lastRawCounters.elapsed) {
        this.offsets.elapsed = 0;
      }
      this.lastRawCounters.elapsed = raw.elapsedTime;
    }
    if (raw.totalDistance !== undefined) {
      if (raw.totalDistance < this.lastRawCounters.distance) {
        this.offsets.distance = 0;
      }
      this.lastRawCounters.distance = raw.totalDistance;
    }
    if (raw.totalEnergy !== undefined) {
      if (raw.totalEnergy < this.lastRawCounters.energy) {
        this.offsets.energy = 0;
      }
      this.lastRawCounters.energy = raw.totalEnergy;
    }
  }

  private sessionBike(raw: BikeState): BikeState {
    const smoothedCadence = this.cadenceAverage.value();
    const smoothedSpeed = this.speedAverage.value();
    return {
      ...raw,
      instantaneousCadence:
        smoothedCadence === undefined
          ? raw.instantaneousCadence
          : Math.round(smoothedCadence),
      instantaneousSpeed:
        smoothedSpeed === undefined
          ? raw.instantaneousSpeed
          : smoothedSpeed,
      elapsedTime: sessionValue(raw.elapsedTime, this.offsets.elapsed),
      totalDistance: sessionValue(raw.totalDistance, this.offsets.distance),
      totalEnergy: sessionValue(raw.totalEnergy, this.offsets.energy),
    };
  }
}
