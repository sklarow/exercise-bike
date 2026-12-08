import type { TelemetryActivity } from '../../ports/telemetry-source';

export type IntensitySource =
  | 'both'
  | 'watts'
  | 'bpm'
  | 'cadence'
  | 'paused'
  | 'inactive'
  | 'coast';

export interface MoveIntensityInput {
  watts?: number;
  bpm?: number;
  cadenceRpm?: number;
  restingHr: number;
  maxHr: number;
  moderateWatts: number;
  activity?: TelemetryActivity | 'unknown';
  paused?: boolean;
}

export interface MoveIntensity {
  intensity: number;
  source: IntensitySource;
}
