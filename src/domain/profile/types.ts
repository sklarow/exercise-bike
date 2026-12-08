export type Sex = 'male' | 'female' | 'other' | 'unspecified';
export type VibeTheme = 'blue' | 'green' | 'violet' | 'amber';
export type HeartRatePreference = 'ask' | 'strap' | 'skip';
export type CalibrationMode = 'auto' | 'manual';
export type WorkoutKind = 'free' | 'program';
export type EndedReason =
  | 'completed'
  | 'stopped'
  | 'idle'
  | 'reset'
  | 'disconnect'
  | 'pagehide';

export interface ProfileDevices {
  bikeId?: string;
  bikeName?: string;
  heartRateId?: string;
  heartRateName?: string;
  lastConnectedAtEpochMs?: number;
}

export interface ProfileCalibration {
  mode: CalibrationMode;
  manualWatts?: number;
  /** Auto-calibrated baseline, in watts. */
  autoWatts: number;
  /** Recent valid average-watt samples; at most PROFILE_CONFIG limit. */
  samples: number[];
}

export interface WorkoutRecord {
  id: string;
  profileId: string;
  startedAtEpochMs: number;
  endedAtEpochMs: number;
  localDateKey: string;
  durationSeconds: number;
  pointsEarned: number;
  moderateWattsUsed: number;
  maxHrUsed: number;
  restingHrUsed: number;
  avgWatts?: number;
  maxWatts?: number;
  avgBpm?: number;
  maxBpm?: number;
  avgCadenceRpm?: number;
  distanceKm?: number;
  /** Only completed records are persisted. */
  status: 'completed';
  kind: WorkoutKind;
  endedReason: EndedReason;
  programId?: string;
  programName?: string;
  score?: number;
  cadencePercent?: number;
  resistancePercent?: number;
  pointsRulesVersion: 1;
}

export interface Profile {
  id: string;
  name: string;
  vibeTheme: VibeTheme;
  dateOfBirth?: string;
  dateOfBirthEstimated?: boolean;
  weightKg?: number;
  heightCm?: number;
  sex: Sex;
  maxHeartRateOverride?: number;
  restingHr: number;
  calibration: ProfileCalibration;
  devices: ProfileDevices;
  heartRatePreference: HeartRatePreference;
  workoutHistory: WorkoutRecord[];
  lastWeightUpdatedAtEpochMs?: number;
  weightReminderSnoozedUntilEpochMs?: number;
  createdAtEpochMs: number;
  updatedAtEpochMs: number;
}

export interface ProfileDocument {
  version: 1;
  activeProfileId: string | null;
  profiles: Profile[];
}

export interface LegacyProfileData {
  age?: number;
  bikeDeviceId?: string;
  heartRateDeviceId?: string;
}

export interface ProfileInput {
  name: string;
  dateOfBirth?: string;
  weightKg?: number;
  heightCm?: number;
  sex?: Sex;
  maxHeartRateOverride?: number;
  restingHr?: number;
  vibeTheme?: VibeTheme;
  dateOfBirthEstimated?: boolean;
}

export interface ProfilePatch {
  name?: string;
  /** null clears the date. */
  dateOfBirth?: string | null;
  dateOfBirthEstimated?: boolean;
  /** null clears the value. */
  weightKg?: number | null;
  heightCm?: number | null;
  sex?: Sex;
  /** null removes the override. */
  maxHeartRateOverride?: number | null;
  restingHr?: number;
  vibeTheme?: VibeTheme;
  calibrationMode?: CalibrationMode;
  manualWatts?: number | null;
  heartRatePreference?: HeartRatePreference;
}
