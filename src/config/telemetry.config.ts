/**
 * Telemetry smoothing, activity thresholds, and session aggregation policy.
 */
export const TELEMETRY_CONFIG = {
  /** Rolling window used for displayed cadence and speed. */
  rollingAverageWindowMs: 3_000,
  /** A gap larger than this is not folded into session averages. */
  sessionAverageMaxGapMs: 2_000,
  /** Cadence above this value counts as pedaling. */
  activityCadenceRpm: 0.5,
  /** Time base used by kcal/hour calculations. */
  millisecondsPerHour: 3_600_000,
} as const;
