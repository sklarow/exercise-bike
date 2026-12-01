/**
 * CLI scan/connection defaults. All durations are milliseconds.
 */
export const CLI_CONFIG = {
  defaultScanMs: 10_000,
  ftmsFallbackScanMs: 5_000,
  heartRateFallbackScanMs: 5_000,
  adapterPowerOnTimeoutMs: 15_000,
  connectTimeoutMs: 20_000,
  disconnectTimeoutMs: 5_000,
  gattReadTimeoutMs: 5_000,
} as const;
