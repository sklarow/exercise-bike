/**
 * Simulated bike defaults and auto-vary parameters. Mock-only; never used by
 * the real Web Bluetooth source.
 */
export const SIMULATION_CONFIG = {
  tickMs: 100,
  /** Heart-rate straps notify about once per second. */
  heartRateTickMs: 1_000,
  strapBatteryLevel: 85,
  maxTickDeltaSeconds: 0.5,
  speedKmhPerRpm: 0.3797,
  kmhToMetersPerSecondDivisor: 3.6,
  /** Energy display conversion used by the mock's power integration. */
  kcalWattSecondDivisor: 1046,
  defaults: {
    cadenceRpm: 72,
    powerW: 160,
    resistance: 64,
    heartRateBpm: 120,
    strapConnected: true,
  },
  auto: {
    cadenceBaseRpm: 70,
    cadenceAmplitudeRpm: 35,
    cadenceAngularFrequency: 0.4,
    powerBaseW: 160,
    powerAmplitudeW: 100,
    powerPhase: 0.6,
    heartRateBaseBpm: 128,
    heartRateAmplitudeBpm: 32,
    heartRateAngularFrequency: 0.25,
  },
} as const;
