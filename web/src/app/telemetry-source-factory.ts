import type { Clock } from '../../../src/ports/clock';
import type { HeartRateSource } from '../../../src/ports/heart-rate-source';
import type { SimulationControls } from '../../../src/ports/simulation';
import type { TelemetrySource } from '../../../src/ports/telemetry-source';
import { MockHeartRateSource } from '../adapters/mock-heart-rate-source';
import { MockTelemetrySource } from '../adapters/mock-source';
import { WebBluetoothHeartRateSource } from '../adapters/web-bluetooth-heart-rate-source';
import { WebBluetoothTelemetrySource } from '../adapters/web-bluetooth-source';

export interface TelemetrySourceChoice {
  source: TelemetrySource;
  simulation?: SimulationControls;
}

export interface TelemetrySourceOptions {
  mock: boolean;
  savedDeviceId?: string;
  forcePair?: boolean;
  allowChooser?: boolean;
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
    source: new WebBluetoothTelemetrySource(
      options.savedDeviceId,
      options.forcePair === true,
      options.allowChooser !== false,
    ),
  };
}

export interface HeartRateSourceOptions {
  mock: boolean;
  simulation?: SimulationControls;
  savedDeviceId?: string;
  forcePair?: boolean;
  allowChooser?: boolean;
  clock: Clock;
}

export function createHeartRateSource(
  options: HeartRateSourceOptions,
): HeartRateSource {
  if (options.mock) {
    if (!options.simulation) {
      throw new Error('Mock heart-rate source requires simulation controls.');
    }
    return new MockHeartRateSource(options.simulation, options.clock);
  }
  return new WebBluetoothHeartRateSource(
    options.savedDeviceId,
    options.forcePair === true,
    options.allowChooser !== false,
  );
}
