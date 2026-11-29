/**
 * Heart-rate physiology policy. Colors belong to the theme layer.
 */
export const HEART_RATE_CONFIG = {
  /** MHR = maxHeartRateBase - age. */
  maxHeartRateBase: 220,
  minAge: 10,
  maxAge: 100,
  defaultAge: 35,
  /** Lower bounds of zones 1-5 as fractions of max heart rate. */
  zoneThresholds: [0.5, 0.6, 0.7, 0.8, 0.9],
  /** Resistance/pulse intensity is zero below this fraction of MHR. */
  intensityFloor: 0.5,
} as const;
