/** Browser-only application keys and query parameters. */
export const STORAGE_KEYS = {
  /** Versioned multi-profile document. */
  profileDocument: 'yesoul-profiles',
  profileBackup: 'yesoul-profiles-backup',
  /** Legacy single-profile values, read once for migration. */
  deviceId: 'yesoul-device-id',
  heartRateDeviceId: 'yesoul-hr-device-id',
  age: 'yesoul-age',
  theme: 'yesoul-theme',
} as const;

export const QUERY_PARAMS = {
  mock: 'mock',
  demo: 'demo',
  programSpeed: 'programSpeed',
} as const;

export const APP_CONFIG = {
  /** Query value used to enable a feature flag. */
  enabledQueryValue: '1',
  defaultProgramSpeed: 1,
  wakeLockType: 'screen',
  androidChromePackage: 'com.android.chrome',
} as const;
