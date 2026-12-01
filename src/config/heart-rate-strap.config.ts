/**
 * Policy for the heart-rate strap source. Physiology (max HR, zone thresholds)
 * stays in heart-rate.config.ts; these values describe a BLE heart-rate stream.
 */
export const HEART_RATE_STRAP_CONFIG = {
  /** HRS notifies about once per second; allow two missed samples. */
  staleAfterMs: 3_000,
  /** Values outside this range are treated as "no reading". */
  minBpm: 15,
  maxBpm: 255,
} as const;
