/**
 * Heart-rate / cadence wave policy for the sunrise horizon.
 *
 * Each beat spawns one ribbon at the horizon. Ribbons travel upward and fade
 * over a fixed lifetime; when the source stops, existing ribbons finish their
 * trip and no new ones are born.
 */
import { TELEMETRY_CONFIG } from '../../../../src/config/telemetry.config';

export type WaveSource = 'heartRate' | 'cadence' | 'none';

export interface SunriseWavesConfig {
  readonly travelSeconds: number;
  readonly maxWaves: number;
}

/** Heart rate wins whenever it has a reading; cadence only while pedaling. */
export function resolveWaveSource(
  heartRateBpm: number | undefined,
  cadenceRpm: number,
  cadenceThresholdRpm = TELEMETRY_CONFIG.activityCadenceRpm,
): WaveSource {
  if (
    heartRateBpm !== undefined &&
    Number.isFinite(heartRateBpm) &&
    heartRateBpm > 0
  ) {
    return 'heartRate';
  }
  if (Number.isFinite(cadenceRpm) && cadenceRpm > cadenceThresholdRpm) {
    return 'cadence';
  }
  return 'none';
}

export class SunriseWaves {
  /** 0–1 travel progress per slot; -1 means the slot is empty. */
  readonly progress: Float32Array;
  private lastBeatPhase = 0;

  constructor(private readonly config: SunriseWavesConfig) {
    this.progress = new Float32Array(config.maxWaves);
    this.progress.fill(-1);
  }

  update(
    dt: number,
    source: WaveSource,
    beatPhase: number,
  ): Float32Array {
    if (Number.isFinite(beatPhase)) {
      if (source !== 'none' && beatPhase < this.lastBeatPhase) {
        this.spawn();
      }
      this.lastBeatPhase = beatPhase;
    }

    const step =
      Number.isFinite(dt) && this.config.travelSeconds > 0
        ? Math.max(0, dt) / this.config.travelSeconds
        : 0;

    for (let i = 0; i < this.progress.length; i += 1) {
      if (this.progress[i] < 0) continue;
      this.progress[i] += step;
      if (this.progress[i] >= 1) this.progress[i] = -1;
    }

    return this.progress;
  }

  reset(): void {
    this.progress.fill(-1);
    this.lastBeatPhase = 0;
  }

  private spawn(): void {
    let slot = -1;
    let oldest = -2;
    for (let i = 0; i < this.progress.length; i += 1) {
      if (this.progress[i] < 0) {
        slot = i;
        break;
      }
      if (this.progress[i] > oldest) {
        oldest = this.progress[i];
        slot = i;
      }
    }
    if (slot >= 0) this.progress[slot] = 0;
  }
}
