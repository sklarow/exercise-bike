import type { Cancelable, Clock } from '../../../src/ports/clock';
import type {
  SimulationControls,
  SimulationInputs,
} from '../../../src/ports/simulation';
import type {
  TelemetryConnectionInfo,
  TelemetryEvent,
  TelemetrySource,
} from '../../../src/ports/telemetry-source';
import { SIMULATION_CONFIG } from '../config/simulation.config';

const DEFAULTS: SimulationInputs = {
  pedaling: true,
  cadenceRpm: SIMULATION_CONFIG.defaults.cadenceRpm,
  powerW: SIMULATION_CONFIG.defaults.powerW,
  resistance: SIMULATION_CONFIG.defaults.resistance,
  heartRateConnected: true,
  heartRateBpm: SIMULATION_CONFIG.defaults.heartRateBpm,
  strapConnected: SIMULATION_CONFIG.defaults.strapConnected,
  autoVary: false,
};

/**
 * Simulated bike source. Telemetry and control surfaces are separate: the app
 * consumes the TelemetrySource port, while the dev panel consumes
 * SimulationControls.
 */
export class MockTelemetrySource
  implements TelemetrySource, SimulationControls
{
  private inputs: SimulationInputs = { ...DEFAULTS };
  private readonly listeners = new Set<(event: TelemetryEvent) => void>();
  private readonly controlsListeners = new Set<
    (inputs: SimulationInputs) => void
  >();
  private ticker?: Cancelable;
  private lastSample = 0;
  private elapsed = 0;
  private distance = 0;
  private energy = 0;

  constructor(private readonly clock: Clock) {}

  subscribe(listener: (event: TelemetryEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeControls(
    listener: (inputs: SimulationInputs) => void,
  ): () => void {
    this.controlsListeners.add(listener);
    return () => {
      this.controlsListeners.delete(listener);
    };
  }

  getInputs(): SimulationInputs {
    return { ...this.inputs };
  }

  setInputs(patch: Partial<SimulationInputs>): void {
    this.inputs = { ...this.inputs, ...patch };
    this.notifyControls();
  }

  async connect(): Promise<TelemetryConnectionInfo> {
    if (this.ticker) return { deviceName: 'Simulated bike' };
    this.lastSample = this.clock.now();
    this.ticker = this.clock.every(SIMULATION_CONFIG.tickMs, () =>
      this.tick(),
    );
    return { deviceName: 'Simulated bike' };
  }

  disconnect(): void {
    this.ticker?.cancel();
    this.ticker = undefined;
  }

  private notifyControls(): void {
    const snapshot = this.getInputs();
    for (const listener of this.controlsListeners) listener(snapshot);
  }

  private emit(event: TelemetryEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  private tick(): void {
    const now = this.clock.now();
    const dt = Math.min(
      SIMULATION_CONFIG.maxTickDeltaSeconds,
      (now - this.lastSample) / 1000,
    );
    this.lastSample = now;

    const inputs = this.inputs;
    const auto = SIMULATION_CONFIG.auto;
    if (inputs.autoVary) {
      const t = now / 1000;
      const cadence =
        auto.cadenceBaseRpm +
        auto.cadenceAmplitudeRpm *
          Math.sin(t * auto.cadenceAngularFrequency);
      const power = Math.round(
        auto.powerBaseW +
          auto.powerAmplitudeW *
            Math.sin(t * auto.cadenceAngularFrequency + auto.powerPhase),
      );
      const heartRate = Math.round(
        auto.heartRateBaseBpm +
          auto.heartRateAmplitudeBpm *
            Math.sin(t * auto.heartRateAngularFrequency),
      );
      this.inputs = {
        ...inputs,
        cadenceRpm: Math.round(cadence),
        powerW: power,
        heartRateBpm: heartRate,
      };
      this.notifyControls();
    }

    const active = this.inputs;
    const cadence = active.pedaling ? active.cadenceRpm : 0;
    const power = active.pedaling ? active.powerW : 0;
    const speed = cadence * SIMULATION_CONFIG.speedKmhPerRpm;

    if (active.pedaling) {
      this.elapsed += dt;
      this.distance +=
        (speed / SIMULATION_CONFIG.kmhToMetersPerSecondDivisor) * dt;
      this.energy +=
        (power * dt) / SIMULATION_CONFIG.kcalWattSecondDivisor;
    }

    this.emit({
      type: 'data',
      flags: 0,
      activity: active.pedaling ? 'riding' : 'idle',
      clear: active.heartRateConnected ? undefined : ['heartRate'],
      data: {
        instantaneousSpeed: Number(speed.toFixed(2)),
        instantaneousCadence: Number(cadence.toFixed(1)),
        instantaneousPower: Math.round(power),
        resistanceLevel: active.resistance,
        heartRate: active.heartRateConnected
          ? Math.round(active.heartRateBpm)
          : undefined,
        totalDistance: Math.round(this.distance),
        totalEnergy: Math.round(this.energy),
        elapsedTime: Math.round(this.elapsed),
      },
    });
  }
}
