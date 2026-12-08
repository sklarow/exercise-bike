/**
 * Rider profile policy: biometric bounds, calibration baselines, history and
 * reminder limits. Values are immutable and use explicit unit suffixes.
 */
export const PROFILE_CONFIG = {
  schemaVersion: 1,
  maxNameLength: 40,
  defaultAge: 35,
  defaultWeightKg: 75,
  defaultHeightCm: 175,
  weightKg: { min: 30, max: 250 },
  heightCm: { min: 100, max: 250 },
  restingHr: { min: 40, max: 120, default: 70 },
  maxHeartRateOverride: { min: 100, max: 230 },
  moderateWatts: { min: 50, max: 250 },
  /** Casual moderate cycling baseline by sex, in watts per kilogram. */
  sexBaselineWattsPerKg: {
    male: 1.6,
    female: 1.3,
    other: 1.45,
    unspecified: 1.45,
  },
  calibration: {
    /** Only rides at least this long influence the baseline. */
    minRideSeconds: 600,
    /** Most recent valid average-watt samples kept per profile. */
    sampleLimit: 10,
    /** Auto baseline moves this fraction toward the sample median. */
    smoothing: 0.1,
    /** Auto baseline stays within this band of the weight/sex baseline. */
    baselineBand: 0.25,
  },
  historyLimit: 365,
  weightReminderDays: 14,
  weightSnoozeDays: 3,
  defaultVibeTheme: 'blue',
  vibeThemes: ['blue', 'green', 'violet', 'amber'],
} as const;

export const MILLISECONDS_PER_DAY = 86_400_000;
