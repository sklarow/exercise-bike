import type { HeartRateMeasurement } from '../domain/heart-rate/types';

export interface HeartRateConnectionInfo {
  deviceId?: string;
  deviceName?: string;
  /** Decoded 0x2A38 value when readable, e.g. "Chest". */
  sensorLocation?: string;
}

export type HeartRateEvent =
  | { type: 'sample'; sample: HeartRateMeasurement }
  | { type: 'battery'; level: number }
  | { type: 'diagnostic'; message: string; error?: unknown }
  | { type: 'disconnected' }
  | { type: 'error'; error: Error; fatal: boolean };

/**
 * Heart-rate strap source. Separate from TelemetrySource because a strap
 * disconnect is non-terminal: the bike session keeps running and HR falls
 * back or clears.
 */
export interface HeartRateSource {
  connect(): Promise<HeartRateConnectionInfo>;
  disconnect(): void;
  subscribe(listener: (event: HeartRateEvent) => void): () => void;
}
