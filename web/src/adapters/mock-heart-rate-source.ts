import type { Cancelable, Clock } from '../../../src/ports/clock';
import type {
  HeartRateConnectionInfo,
  HeartRateEvent,
  HeartRateSource,
} from '../../../src/ports/heart-rate-source';
import type { SimulationControls } from '../../../src/ports/simulation';
import { SIMULATION_CONFIG } from '../config/simulation.config';

/**
 * Simulated chest strap. Reads the same SimulationInputs as the mock bike but
 * emits only heart-rate events, so the real merge path is exercised without
 * adding samples to the bike telemetry stream.
 */
export class MockHeartRateSource implements HeartRateSource {
  private readonly listeners = new Set<(event: HeartRateEvent) => void>();
  private ticker?: Cancelable;

  constructor(
    private readonly controls: SimulationControls,
    private readonly clock: Clock,
  ) {}

  subscribe(listener: (event: HeartRateEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async connect(): Promise<HeartRateConnectionInfo> {
    if (!this.ticker) {
      this.ticker = this.clock.every(
        SIMULATION_CONFIG.heartRateTickMs,
        () => this.tick(),
      );
      this.emit({
        type: 'battery',
        level: SIMULATION_CONFIG.strapBatteryLevel,
      });
    }
    return { deviceName: 'Simulated chest strap' };
  }

  disconnect(): void {
    this.ticker?.cancel();
    this.ticker = undefined;
  }

  private tick(): void {
    const inputs = this.controls.getInputs();
    this.emit({
      type: 'sample',
      sample: {
        flags: 0,
        bpm: inputs.strapConnected ? Math.round(inputs.heartRateBpm) : 0,
        contact: inputs.strapConnected ? 'contact' : 'no-contact',
        rrIntervalsMs: [],
      },
    });
  }

  private emit(event: HeartRateEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}
