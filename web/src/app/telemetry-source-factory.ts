import type { Clock } from '../../../src/ports/clock';
import type { SimulationControls } from '../../../src/ports/simulation';
import type { TelemetrySource } from '../../../src/ports/telemetry-source';
import { MockTelemetrySource } from '../adapters/mock-source';
import { WebBluetoothTelemetrySource } from '../adapters/web-bluetooth-source';

export interface TelemetrySourceChoice {
  source: TelemetrySource;
  simulation?: SimulationControls;
}

export interface TelemetrySourceOptions {
  mock: boolean;
  savedDeviceId?: string;
  clock: Clock;
}

export function createTelemetrySource(
  options: TelemetrySourceOptions,
): TelemetrySourceChoice {
  if (options.mock) {
    const source = new MockTelemetrySource(options.clock);
    return { source, simulation: source };
  }
  return {
    source: new WebBluetoothTelemetrySource(options.savedDeviceId),
  };
}
