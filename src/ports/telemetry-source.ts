import type {
  IndoorBikeData,
  TrainingStatus,
} from '../domain/telemetry/types';

export type TelemetryActivity = 'riding' | 'idle';

export type TelemetryEvent =
  | {
      type: 'data';
      data: IndoorBikeData;
      flags: number;
      /** Sources that can normalize activity alongside a sample. */
      activity?: TelemetryActivity;
      /** Fields known to be absent in this sample (e.g. HR disconnected). */
      clear?: readonly (keyof IndoorBikeData)[];
    }
  | { type: 'training-status'; status: TrainingStatus }
  | { type: 'activity'; activity: TelemetryActivity }
  | { type: 'battery'; level: number }
  | { type: 'diagnostic'; message: string; error?: unknown }
  | { type: 'disconnected' }
  | { type: 'error'; error: Error; fatal: boolean };

export interface TelemetryConnectionInfo {
  deviceId?: string;
  deviceName?: string;
}

/**
 * Normalized telemetry source. Hardware, mock, and future heart-rate strap
 * adapters share this lifecycle and event contract.
 */
export interface TelemetrySource {
  connect(): Promise<TelemetryConnectionInfo>;
  disconnect(): void;
  subscribe(listener: (event: TelemetryEvent) => void): () => void;
}
