import { PROFILE_CONFIG } from '../../config/profile.config';
import { clamp } from '../../format/numeric';
import {
  defaultCalibration,
  nudgeCalibration,
  normalizeCalibration,
} from './calibration';
import { estimateDateOfBirth, isValidDateOfBirth } from './age';
import type {
  CalibrationMode,
  EndedReason,
  HeartRatePreference,
  LegacyProfileData,
  Profile,
  ProfileCalibration,
  ProfileDevices,
  ProfileDocument,
  ProfileInput,
  ProfilePatch,
  Sex,
  VibeTheme,
  WorkoutKind,
  WorkoutRecord,
} from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function cleanString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

function clampOrDefault(
  value: unknown,
  bounds: { min: number; max: number },
  fallback: number,
): number {
  return finite(value) ? clamp(value, bounds.min, bounds.max) : fallback;
}

function normalizeSex(value: unknown): Sex {
  return value === 'male' ||
    value === 'female' ||
    value === 'other' ||
    value === 'unspecified'
    ? value
    : 'unspecified';
}

function normalizeVibeTheme(value: unknown): VibeTheme {
  return PROFILE_CONFIG.vibeThemes.includes(value as VibeTheme)
    ? (value as VibeTheme)
    : PROFILE_CONFIG.defaultVibeTheme;
}

function normalizeHeartRatePreference(value: unknown): HeartRatePreference {
  return value === 'strap' || value === 'skip' ? value : 'ask';
}

function normalizeCalibrationMode(value: unknown): CalibrationMode {
  return value === 'manual' ? 'manual' : 'auto';
}

export function initialsForName(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) return '?';
  if (words.length === 1) {
    return Array.from(words[0]).slice(0, 2).join('').toUpperCase();
  }
  return `${Array.from(words[0])[0] ?? ''}${Array.from(words[1])[0] ?? ''}`.toUpperCase();
}

function sanitizeDevices(value: unknown): ProfileDevices {
  if (!isRecord(value)) return {};
  const devices: ProfileDevices = {};
  const bikeId = cleanString(value.bikeId);
  const bikeName = cleanString(value.bikeName);
  const heartRateId = cleanString(value.heartRateId);
  const heartRateName = cleanString(value.heartRateName);
  if (bikeId) devices.bikeId = bikeId;
  if (bikeName) devices.bikeName = bikeName;
  if (heartRateId) devices.heartRateId = heartRateId;
  if (heartRateName) devices.heartRateName = heartRateName;
  if (finite(value.lastConnectedAtEpochMs)) {
    devices.lastConnectedAtEpochMs = value.lastConnectedAtEpochMs;
  }
  return devices;
}

function sanitizeCalibration(
  value: unknown,
  profile: Pick<Profile, 'weightKg' | 'sex'>,
): ProfileCalibration {
  if (!isRecord(value)) {
    return defaultCalibration(profile.weightKg, profile.sex);
  }
  const samples = Array.isArray(value.samples)
    ? value.samples.filter(finite).slice(-PROFILE_CONFIG.calibration.sampleLimit)
    : [];
  const base: Profile = {
    id: '',
    name: '',
    vibeTheme: PROFILE_CONFIG.defaultVibeTheme,
    sex: profile.sex,
    weightKg: profile.weightKg,
    restingHr: PROFILE_CONFIG.restingHr.default,
    calibration: {
      mode: normalizeCalibrationMode(value.mode),
      ...(finite(value.manualWatts)
        ? {
            manualWatts: clamp(
              value.manualWatts,
              PROFILE_CONFIG.moderateWatts.min,
              PROFILE_CONFIG.moderateWatts.max,
            ),
          }
        : {}),
      autoWatts: finite(value.autoWatts) ? value.autoWatts : 0,
      samples,
    },
    devices: {},
    heartRatePreference: 'ask',
    workoutHistory: [],
    createdAtEpochMs: 0,
    updatedAtEpochMs: 0,
  };
  return normalizeCalibration(base);
}

const ENDED_REASONS = new Set<EndedReason>([
  'completed',
  'stopped',
  'idle',
  'reset',
  'disconnect',
  'pagehide',
]);

const KINDS = new Set<WorkoutKind>(['free', 'program']);

export function sanitizeWorkoutRecord(value: unknown): WorkoutRecord | undefined {
  if (!isRecord(value)) return undefined;
  const id = cleanString(value.id);
  const profileId = cleanString(value.profileId);
  const localDateKey = cleanString(value.localDateKey);
  if (!id || !profileId || !localDateKey) return undefined;
  if (!finite(value.startedAtEpochMs) || !finite(value.endedAtEpochMs)) {
    return undefined;
  }
  if (!finite(value.durationSeconds) || value.durationSeconds < 0) {
    return undefined;
  }
  if (!finite(value.pointsEarned) || value.pointsEarned < 0) return undefined;
  if (!finite(value.moderateWattsUsed)) return undefined;
  if (!finite(value.maxHrUsed) || !finite(value.restingHrUsed)) return undefined;
  if (value.status !== 'completed') return undefined;
  if (!KINDS.has(value.kind as WorkoutKind)) return undefined;
  if (!ENDED_REASONS.has(value.endedReason as EndedReason)) return undefined;
  if (value.pointsRulesVersion !== 1) return undefined;
  const record: WorkoutRecord = {
    id,
    profileId,
    startedAtEpochMs: value.startedAtEpochMs,
    endedAtEpochMs: value.endedAtEpochMs,
    localDateKey,
    durationSeconds: value.durationSeconds,
    pointsEarned: value.pointsEarned,
    moderateWattsUsed: value.moderateWattsUsed,
    maxHrUsed: value.maxHrUsed,
    restingHrUsed: value.restingHrUsed,
    status: 'completed',
    kind: value.kind as WorkoutKind,
    endedReason: value.endedReason as EndedReason,
    pointsRulesVersion: 1,
  };
  const optionalNumbers: Array<
    | 'avgWatts'
    | 'maxWatts'
    | 'avgBpm'
    | 'maxBpm'
    | 'avgCadenceRpm'
    | 'distanceKm'
    | 'score'
    | 'cadencePercent'
    | 'resistancePercent'
  > = [
    'avgWatts',
    'maxWatts',
    'avgBpm',
    'maxBpm',
    'avgCadenceRpm',
    'distanceKm',
    'score',
    'cadencePercent',
    'resistancePercent',
  ];
  for (const key of optionalNumbers) {
    if (finite(value[key])) record[key] = value[key] as number;
  }
  const programId = cleanString(value.programId);
  const programName = cleanString(value.programName);
  if (programId) record.programId = programId;
  if (programName) record.programName = programName;
  return record;
}

export function sanitizeProfile(value: unknown, nowEpochMs: number): Profile | undefined {
  if (!isRecord(value)) return undefined;
  const id = cleanString(value.id);
  const rawName = cleanString(value.name);
  if (!id || !rawName) return undefined;
  const name = rawName.slice(0, PROFILE_CONFIG.maxNameLength);
  const dateOfBirth =
    typeof value.dateOfBirth === 'string' && isValidDateOfBirth(value.dateOfBirth)
      ? value.dateOfBirth
      : undefined;
  const weightKg = finite(value.weightKg)
    ? clamp(
        value.weightKg,
        PROFILE_CONFIG.weightKg.min,
        PROFILE_CONFIG.weightKg.max,
      )
    : undefined;
  const heightCm = finite(value.heightCm)
    ? clamp(
        value.heightCm,
        PROFILE_CONFIG.heightCm.min,
        PROFILE_CONFIG.heightCm.max,
      )
    : undefined;
  const sex = normalizeSex(value.sex);
  const restingHr = clampOrDefault(
    value.restingHr,
    PROFILE_CONFIG.restingHr,
    PROFILE_CONFIG.restingHr.default,
  );
  const maxHeartRateOverride =
    finite(value.maxHeartRateOverride) &&
    value.maxHeartRateOverride >= PROFILE_CONFIG.maxHeartRateOverride.min &&
    value.maxHeartRateOverride <= PROFILE_CONFIG.maxHeartRateOverride.max
      ? Math.round(value.maxHeartRateOverride)
      : undefined;
  const base: Profile = {
    id,
    name,
    vibeTheme: normalizeVibeTheme(value.vibeTheme),
    ...(dateOfBirth ? { dateOfBirth } : {}),
    ...(value.dateOfBirthEstimated === true
      ? { dateOfBirthEstimated: true }
      : {}),
    ...(weightKg !== undefined ? { weightKg } : {}),
    ...(heightCm !== undefined ? { heightCm } : {}),
    sex,
    ...(maxHeartRateOverride !== undefined ? { maxHeartRateOverride } : {}),
    restingHr,
    calibration: sanitizeCalibration(value.calibration, { weightKg, sex }),
    devices: sanitizeDevices(value.devices),
    heartRatePreference: normalizeHeartRatePreference(value.heartRatePreference),
    workoutHistory: Array.isArray(value.workoutHistory)
      ? value.workoutHistory
          .map(sanitizeWorkoutRecord)
          .filter((record): record is WorkoutRecord => record !== undefined)
          .slice(-PROFILE_CONFIG.historyLimit)
      : [],
    ...(finite(value.lastWeightUpdatedAtEpochMs)
      ? { lastWeightUpdatedAtEpochMs: value.lastWeightUpdatedAtEpochMs }
      : {}),
    ...(finite(value.weightReminderSnoozedUntilEpochMs)
      ? { weightReminderSnoozedUntilEpochMs: value.weightReminderSnoozedUntilEpochMs }
      : {}),
    createdAtEpochMs: finite(value.createdAtEpochMs)
      ? value.createdAtEpochMs
      : nowEpochMs,
    updatedAtEpochMs: finite(value.updatedAtEpochMs)
      ? value.updatedAtEpochMs
      : nowEpochMs,
  };
  return base;
}

export function sanitizeProfileDocument(
  value: unknown,
  nowEpochMs: number,
): ProfileDocument | undefined {
  if (!isRecord(value) || value.version !== PROFILE_CONFIG.schemaVersion) {
    return undefined;
  }
  const profiles = Array.isArray(value.profiles)
    ? value.profiles
        .map((profile) => sanitizeProfile(profile, nowEpochMs))
        .filter((profile): profile is Profile => profile !== undefined)
    : [];
  const unique: Profile[] = [];
  const ids = new Set<string>();
  for (const profile of profiles) {
    if (ids.has(profile.id)) continue;
    ids.add(profile.id);
    unique.push(profile);
  }
  const requestedActive = cleanString(value.activeProfileId);
  const activeProfileId =
    requestedActive && ids.has(requestedActive)
      ? requestedActive
      : unique[0]?.id ?? null;
  return {
    version: 1,
    activeProfileId,
    profiles: unique,
  };
}

export function createProfile(
  input: ProfileInput,
  id: string,
  nowEpochMs: number,
): Profile {
  const name = input.name.trim().slice(0, PROFILE_CONFIG.maxNameLength);
  if (name === '') throw new Error('Profile name is required');
  const weightKg = finite(input.weightKg)
    ? clamp(input.weightKg, PROFILE_CONFIG.weightKg.min, PROFILE_CONFIG.weightKg.max)
    : undefined;
  const heightCm = finite(input.heightCm)
    ? clamp(input.heightCm, PROFILE_CONFIG.heightCm.min, PROFILE_CONFIG.heightCm.max)
    : undefined;
  const sex = normalizeSex(input.sex);
  const dateOfBirth =
    typeof input.dateOfBirth === 'string' && isValidDateOfBirth(input.dateOfBirth)
      ? input.dateOfBirth
      : undefined;
  const profile: Profile = {
    id,
    name,
    vibeTheme: normalizeVibeTheme(input.vibeTheme),
    ...(dateOfBirth ? { dateOfBirth } : {}),
    ...(input.dateOfBirthEstimated === true
      ? { dateOfBirthEstimated: true }
      : {}),
    ...(weightKg !== undefined ? { weightKg } : {}),
    ...(heightCm !== undefined ? { heightCm } : {}),
    sex,
    ...(finite(input.maxHeartRateOverride)
      ? {
          maxHeartRateOverride: clamp(
            input.maxHeartRateOverride,
            PROFILE_CONFIG.maxHeartRateOverride.min,
            PROFILE_CONFIG.maxHeartRateOverride.max,
          ),
        }
      : {}),
    restingHr: clampOrDefault(
      input.restingHr,
      PROFILE_CONFIG.restingHr,
      PROFILE_CONFIG.restingHr.default,
    ),
    calibration: defaultCalibration(weightKg, sex),
    devices: {},
    heartRatePreference: 'ask',
    workoutHistory: [],
    ...(weightKg !== undefined ? { lastWeightUpdatedAtEpochMs: nowEpochMs } : {}),
    createdAtEpochMs: nowEpochMs,
    updatedAtEpochMs: nowEpochMs,
  };
  profile.calibration = normalizeCalibration(profile);
  return profile;
}

export function createProfileDocumentFromLegacy(
  legacy: LegacyProfileData | undefined,
  nowEpochMs: number,
  id: string,
  todayKey: string,
): ProfileDocument {
  const hasLegacy =
    legacy !== undefined &&
    (finite(legacy.age) ||
      cleanString(legacy.bikeDeviceId) !== undefined ||
      cleanString(legacy.heartRateDeviceId) !== undefined);
  if (!hasLegacy) {
    return { version: 1, activeProfileId: null, profiles: [] };
  }
  const age = finite(legacy.age) ? legacy.age : undefined;
  const dateOfBirth =
    age !== undefined ? estimateDateOfBirth(age, todayKey) : undefined;
  const profile = createProfile(
    {
      name: 'Rider',
      ...(dateOfBirth ? { dateOfBirth } : {}),
      ...(dateOfBirth ? { dateOfBirthEstimated: true } : {}),
    },
    id,
    nowEpochMs,
  );
  const bikeId = cleanString(legacy.bikeDeviceId);
  const heartRateId = cleanString(legacy.heartRateDeviceId);
  if (bikeId) profile.devices.bikeId = bikeId;
  if (heartRateId) profile.devices.heartRateId = heartRateId;
  return {
    version: 1,
    activeProfileId: profile.id,
    profiles: [profile],
  };
}

export function patchProfile(
  profile: Profile,
  patch: ProfilePatch,
  nowEpochMs: number,
): Profile {
  const next: Profile = {
    ...profile,
    devices: { ...profile.devices },
    calibration: { ...profile.calibration, samples: [...profile.calibration.samples] },
    workoutHistory: [...profile.workoutHistory],
  };
  if (patch.name !== undefined) {
    const name = patch.name.trim().slice(0, PROFILE_CONFIG.maxNameLength);
    if (name !== '') next.name = name;
  }
  if (patch.dateOfBirth !== undefined) {
    if (patch.dateOfBirth === null) {
      delete next.dateOfBirth;
      next.dateOfBirthEstimated = false;
    } else if (isValidDateOfBirth(patch.dateOfBirth)) {
      next.dateOfBirth = patch.dateOfBirth;
      next.dateOfBirthEstimated = patch.dateOfBirthEstimated === true;
    }
  }
  if (patch.weightKg !== undefined) {
    if (patch.weightKg === null) {
      delete next.weightKg;
      delete next.lastWeightUpdatedAtEpochMs;
      delete next.weightReminderSnoozedUntilEpochMs;
    } else if (finite(patch.weightKg)) {
      next.weightKg = clamp(
        patch.weightKg,
        PROFILE_CONFIG.weightKg.min,
        PROFILE_CONFIG.weightKg.max,
      );
      next.lastWeightUpdatedAtEpochMs = nowEpochMs;
      delete next.weightReminderSnoozedUntilEpochMs;
    }
  }
  if (patch.heightCm !== undefined) {
    if (patch.heightCm === null) delete next.heightCm;
    else if (finite(patch.heightCm)) {
      next.heightCm = clamp(
        patch.heightCm,
        PROFILE_CONFIG.heightCm.min,
        PROFILE_CONFIG.heightCm.max,
      );
    }
  }
  if (patch.sex !== undefined) next.sex = normalizeSex(patch.sex);
  if (patch.maxHeartRateOverride !== undefined) {
    if (
      patch.maxHeartRateOverride === null ||
      !finite(patch.maxHeartRateOverride)
    ) {
      delete next.maxHeartRateOverride;
    } else {
      next.maxHeartRateOverride = clamp(
        patch.maxHeartRateOverride,
        PROFILE_CONFIG.maxHeartRateOverride.min,
        PROFILE_CONFIG.maxHeartRateOverride.max,
      );
    }
  }
  if (patch.restingHr !== undefined) {
    next.restingHr = clampOrDefault(
      patch.restingHr,
      PROFILE_CONFIG.restingHr,
      next.restingHr,
    );
  }
  if (patch.vibeTheme !== undefined) next.vibeTheme = normalizeVibeTheme(patch.vibeTheme);
  if (patch.heartRatePreference !== undefined) {
    next.heartRatePreference = normalizeHeartRatePreference(
      patch.heartRatePreference,
    );
  }
  if (patch.calibrationMode !== undefined) {
    next.calibration.mode = normalizeCalibrationMode(patch.calibrationMode);
  }
  if (patch.manualWatts !== undefined) {
    if (patch.manualWatts === null || !finite(patch.manualWatts)) {
      delete next.calibration.manualWatts;
      next.calibration.mode = 'auto';
    } else {
      next.calibration.manualWatts = clamp(
        patch.manualWatts,
        PROFILE_CONFIG.moderateWatts.min,
        PROFILE_CONFIG.moderateWatts.max,
      );
    }
  }
  next.updatedAtEpochMs = nowEpochMs;
  next.calibration = normalizeCalibration(next);
  return next;
}

export function withWorkout(profile: Profile, record: WorkoutRecord): Profile {
  const history = [...profile.workoutHistory, record].slice(
    -PROFILE_CONFIG.historyLimit,
  );
  const calibration = nudgeCalibration(
    profile,
    record.avgWatts,
    record.durationSeconds,
  );
  return {
    ...profile,
    workoutHistory: history,
    calibration,
    updatedAtEpochMs: record.endedAtEpochMs,
  };
}
