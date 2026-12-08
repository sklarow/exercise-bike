import { PROFILE_CONFIG } from '../../../../src/config/profile.config';
import {
  isValidDateOfBirth,
  resolveAge,
  resolveMaxHeartRate,
} from '../../../../src/domain/profile/age';
import {
  baselineModerateWatts,
  effectiveModerateWatts,
} from '../../../../src/domain/profile/calibration';
import type {
  CalibrationMode,
  Profile,
  Sex,
  VibeTheme,
} from '../../../../src/domain/profile/types';
import { initialsForName } from '../../../../src/domain/profile/schema';
import { dateLabel, vibeClass } from '../dashboard/presenter';

export interface ProfileCardModel {
  id: string;
  name: string;
  initials: string;
  meta: string;
  vibeClass: string;
  active: boolean;
}

function daysBetweenKeys(fromKey: string, toKey: string): number {
  const parse = (key: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
    return match
      ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
      : Number.NaN;
  };
  const from = parse(fromKey);
  const to = parse(toKey);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.max(0, Math.round((to - from) / 86_400_000));
}

export function profileCardModel(
  profile: Profile,
  active: boolean,
  todayKey: string,
): ProfileCardModel {
  const latest = profile.workoutHistory.reduce<string | undefined>(
    (last, record) =>
      last === undefined || record.localDateKey > last
        ? record.localDateKey
        : last,
    undefined,
  );
  let meta = 'No rides yet';
  if (latest !== undefined) {
    const elapsed = daysBetweenKeys(latest, todayKey);
    meta =
      elapsed === 0
        ? 'Last ride today'
        : elapsed === 1
          ? 'Last ride yesterday'
          : `Last ride ${elapsed} days ago`;
  }
  return {
    id: profile.id,
    name: profile.name,
    initials: initialsForName(profile.name),
    meta,
    vibeClass: vibeClass(profile.vibeTheme),
    active,
  };
}

export interface ProfileFormModel {
  age: number;
  maxHr: number;
  effectiveWatts: number;
  baselineWatts: number;
  calibrationMode: CalibrationMode;
  weightLabel: string;
  heightLabel: string;
  bikeName?: string;
  strapName?: string;
}

export function profileFormModel(
  profile: Profile,
  todayKey: string,
): ProfileFormModel {
  return {
    age: resolveAge(profile, todayKey),
    maxHr: resolveMaxHeartRate(profile, todayKey),
    effectiveWatts: effectiveModerateWatts(profile),
    baselineWatts: baselineModerateWatts(profile),
    calibrationMode: profile.calibration.mode,
    weightLabel:
      profile.weightKg === undefined ? 'Not set' : `${profile.weightKg} kg`,
    heightLabel:
      profile.heightCm === undefined ? 'Not set' : `${profile.heightCm} cm`,
    ...(profile.devices.bikeName
      ? { bikeName: profile.devices.bikeName }
      : profile.devices.bikeId
        ? { bikeName: 'Saved bike' }
        : {}),
    ...(profile.devices.heartRateName
      ? { strapName: profile.devices.heartRateName }
      : profile.devices.heartRateId
        ? { strapName: 'Saved strap' }
        : {}),
  };
}

export interface ProfileDraft {
  name: string;
  dateOfBirth: string;
  weight: string;
  height: string;
  sex: Sex;
  restingHr: string;
  maxHeartRateOverride: string;
  vibeTheme: VibeTheme;
  calibrationMode: CalibrationMode;
  manualWatts: string;
}

export interface ProfileValidation {
  valid: boolean;
  errors: string[];
}

function parseOptionalNumber(value: string): number | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function validateProfileDraft(
  draft: ProfileDraft,
  todayKey: string,
): ProfileValidation {
  const errors: string[] = [];
  const name = draft.name.trim();
  if (name === '') errors.push('Name is required.');
  if (name.length > PROFILE_CONFIG.maxNameLength) {
    errors.push(`Name must be ${PROFILE_CONFIG.maxNameLength} characters or fewer.`);
  }
  if (draft.dateOfBirth.trim() !== '') {
    if (!isValidDateOfBirth(draft.dateOfBirth)) {
      errors.push('Date of birth must be a valid YYYY-MM-DD date.');
    } else if (draft.dateOfBirth > todayKey) {
      errors.push('Date of birth cannot be in the future.');
    }
  }
  const weight = parseOptionalNumber(draft.weight);
  if (draft.weight.trim() !== '' && weight === undefined) {
    errors.push('Weight must be a number.');
  } else if (
    weight !== undefined &&
    (weight < PROFILE_CONFIG.weightKg.min || weight > PROFILE_CONFIG.weightKg.max)
  ) {
    errors.push(
      `Weight must be between ${PROFILE_CONFIG.weightKg.min} and ${PROFILE_CONFIG.weightKg.max} kg.`,
    );
  }
  const height = parseOptionalNumber(draft.height);
  if (draft.height.trim() !== '' && height === undefined) {
    errors.push('Height must be a number.');
  } else if (
    height !== undefined &&
    (height < PROFILE_CONFIG.heightCm.min || height > PROFILE_CONFIG.heightCm.max)
  ) {
    errors.push(
      `Height must be between ${PROFILE_CONFIG.heightCm.min} and ${PROFILE_CONFIG.heightCm.max} cm.`,
    );
  }
  const resting = parseOptionalNumber(draft.restingHr);
  if (
    resting !== undefined &&
    (resting < PROFILE_CONFIG.restingHr.min || resting > PROFILE_CONFIG.restingHr.max)
  ) {
    errors.push(
      `Resting HR must be between ${PROFILE_CONFIG.restingHr.min} and ${PROFILE_CONFIG.restingHr.max} bpm.`,
    );
  }
  const maxOverride = parseOptionalNumber(draft.maxHeartRateOverride);
  if (
    maxOverride !== undefined &&
    (maxOverride < PROFILE_CONFIG.maxHeartRateOverride.min ||
      maxOverride > PROFILE_CONFIG.maxHeartRateOverride.max)
  ) {
    errors.push(
      `Max HR override must be between ${PROFILE_CONFIG.maxHeartRateOverride.min} and ${PROFILE_CONFIG.maxHeartRateOverride.max} bpm.`,
    );
  }
  if (draft.calibrationMode === 'manual') {
    const manual = parseOptionalNumber(draft.manualWatts);
    if (
      manual === undefined ||
      manual < PROFILE_CONFIG.moderateWatts.min ||
      manual > PROFILE_CONFIG.moderateWatts.max
    ) {
      errors.push(
        `Manual moderate watts must be between ${PROFILE_CONFIG.moderateWatts.min} and ${PROFILE_CONFIG.moderateWatts.max} W.`,
      );
    }
  }
  return { valid: errors.length === 0, errors };
}

export function profileHeaderModel(profile: Profile): {
  name: string;
  initials: string;
  vibeClass: string;
} {
  return {
    name: profile.name,
    initials: initialsForName(profile.name),
    vibeClass: vibeClass(profile.vibeTheme),
  };
}

export function profileLastRideLabel(
  profile: Profile,
  todayKey: string,
): string {
  return profileCardModel(profile, true, todayKey).meta;
}

export function dateLabelForProfile(
  recordDateKey: string,
  todayKey: string,
): string {
  return dateLabel(recordDateKey, todayKey);
}
