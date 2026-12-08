import { PROFILE_CONFIG } from '../../config/profile.config';
import { clamp } from '../../format/numeric';
import type { Profile, ProfileCalibration, Sex } from './types';

function finite(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value);
}

function clampWatts(value: number): number {
  return clamp(
    value,
    PROFILE_CONFIG.moderateWatts.min,
    PROFILE_CONFIG.moderateWatts.max,
  );
}

export function baselineModerateWatts(profile: Pick<Profile, 'weightKg' | 'sex'>): number {
  const weight = finite(profile.weightKg)
    ? clamp(
        profile.weightKg,
        PROFILE_CONFIG.weightKg.min,
        PROFILE_CONFIG.weightKg.max,
      )
    : PROFILE_CONFIG.defaultWeightKg;
  const factor =
    PROFILE_CONFIG.sexBaselineWattsPerKg[profile.sex] ??
    PROFILE_CONFIG.sexBaselineWattsPerKg.unspecified;
  return clampWatts(Math.round(weight * factor));
}

export function effectiveModerateWatts(profile: Profile): number {
  if (
    profile.calibration.mode === 'manual' &&
    finite(profile.calibration.manualWatts)
  ) {
    return clampWatts(profile.calibration.manualWatts);
  }
  return clampWatts(
    finite(profile.calibration.autoWatts)
      ? profile.calibration.autoWatts
      : baselineModerateWatts(profile),
  );
}

/** Keep auto watts inside the weight/sex baseline band and reset empty samples. */
export function normalizeCalibration(profile: Profile): ProfileCalibration {
  const baseline = baselineModerateWatts(profile);
  const band = PROFILE_CONFIG.calibration.baselineBand;
  const lower = clampWatts(baseline * (1 - band));
  const upper = clampWatts(baseline * (1 + band));
  const samples = Array.isArray(profile.calibration.samples)
    ? profile.calibration.samples.filter(
        (sample) => Number.isFinite(sample) && sample >= 0,
      )
    : [];
  const auto = samples.length === 0
    ? baseline
    : clamp(
        finite(profile.calibration.autoWatts)
          ? profile.calibration.autoWatts
          : baseline,
        lower,
        upper,
      );
  const manual =
    profile.calibration.mode === 'manual' &&
    finite(profile.calibration.manualWatts)
      ? clampWatts(profile.calibration.manualWatts)
      : undefined;
  return {
    mode: profile.calibration.mode === 'manual' && manual !== undefined
      ? 'manual'
      : 'auto',
    ...(manual !== undefined ? { manualWatts: manual } : {}),
    autoWatts: auto,
    samples: samples.slice(-PROFILE_CONFIG.calibration.sampleLimit),
  };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

/** Gently move the auto baseline toward the median of recent rides. */
export function nudgeCalibration(
  profile: Profile,
  avgWatts: number | undefined,
  durationSeconds: number,
): ProfileCalibration {
  if (
    profile.calibration.mode === 'manual' ||
    !finite(avgWatts) ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds < PROFILE_CONFIG.calibration.minRideSeconds
  ) {
    return normalizeCalibration(profile);
  }
  const current = normalizeCalibration(profile);
  const samples = [...current.samples, avgWatts].slice(
    -PROFILE_CONFIG.calibration.sampleLimit,
  );
  const baseline = baselineModerateWatts(profile);
  const band = PROFILE_CONFIG.calibration.baselineBand;
  const target = median(samples);
  const next = clamp(
    current.autoWatts +
      (target - current.autoWatts) * PROFILE_CONFIG.calibration.smoothing,
    baseline * (1 - band),
    baseline * (1 + band),
  );
  return {
    ...current,
    autoWatts: clampWatts(next),
    samples,
  };
}

export function defaultCalibration(
  weightKg: number | undefined,
  sex: Sex,
): ProfileCalibration {
  const baseline = baselineModerateWatts({ weightKg, sex });
  return { mode: 'auto', autoWatts: baseline, samples: [] };
}
