import { PROFILE_CONFIG } from '../../../src/config/profile.config';
import { ageFromDateOfBirth } from '../../../src/domain/profile/age';
import { baselineModerateWatts } from '../../../src/domain/profile/calibration';
import { initialsForName } from '../../../src/domain/profile/schema';
import type { Profile, Sex, VibeTheme } from '../../../src/domain/profile/types';
import type { ProfileEditElements } from './elements';
import {
  validateProfileDraft,
  type ProfileDraft,
} from './profiles/presenter';

export type ProfileEditMode = 'create' | 'edit';

function localDateLabel(epochMs: number): string {
  return new Date(epochMs).toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
  });
}

export function fillProfileForm(
  els: ProfileEditElements,
  profile: Profile | undefined,
  mode: ProfileEditMode,
  todayKey: string,
): void {
  els.title.textContent = mode === 'create' ? 'Add profile' : 'Edit profile';
  els.subtitle.textContent =
    mode === 'create'
      ? 'Create a rider profile for Move Points and workouts.'
      : `${profile?.name ?? 'Rider'} · biometrics, calibration, and devices.`;
  els.deleteProfile.hidden = mode === 'create';
  els.errors.hidden = true;
  els.errors.textContent = '';

  els.name.value = profile?.name ?? '';
  els.vibe.value = profile?.vibeTheme ?? PROFILE_CONFIG.defaultVibeTheme;
  els.dob.value = profile?.dateOfBirth ?? '';
  els.sex.value = profile?.sex ?? 'unspecified';
  els.weight.value =
    profile?.weightKg === undefined ? '' : String(profile.weightKg);
  els.height.value =
    profile?.heightCm === undefined ? '' : String(profile.heightCm);
  els.resting.value = String(
    profile?.restingHr ?? PROFILE_CONFIG.restingHr.default,
  );
  els.maxHrOverride.value =
    profile?.maxHeartRateOverride === undefined
      ? ''
      : String(profile.maxHeartRateOverride);
  els.calibrationMode.value = profile?.calibration.mode ?? 'auto';
  els.manualWatts.value =
    profile?.calibration.manualWatts === undefined
      ? ''
      : String(profile.calibration.manualWatts);
  els.manualWrap.hidden = els.calibrationMode.value !== 'manual';
  els.heartRatePreference.value = profile?.heartRatePreference ?? 'ask';

  els.bike.textContent =
    profile?.devices.bikeName ??
    (profile?.devices.bikeId ? 'Saved bike' : 'Not paired');
  els.strap.textContent =
    profile?.devices.heartRateName ??
    (profile?.devices.heartRateId ? 'Saved strap' : 'Not paired');
  els.member.textContent =
    profile === undefined
      ? 'New profile on this device.'
      : `Member since ${localDateLabel(profile.createdAtEpochMs)}.`;

  els.avatar.textContent = profile ? initialsForName(profile.name) : '—';
  els.avatar.className = `profile-avatar profile-avatar-large vibe-${
    profile?.vibeTheme ?? PROFILE_CONFIG.defaultVibeTheme
  }`;

  updateProfilePreview(els, todayKey);
  updateWeightNote(els, profile);
}

function updateWeightNote(
  els: ProfileEditElements,
  profile: Profile | undefined,
): void {
  if (!profile || profile.weightKg === undefined) {
    els.weightNote.textContent = 'Add weight for better Move Points calibration.';
    return;
  }
  const last = profile.lastWeightUpdatedAtEpochMs;
  if (last === undefined) {
    els.weightNote.textContent = 'Weight is used for calibration.';
    return;
  }
  const days = Math.max(0, Math.floor((Date.now() - last) / 86_400_000));
  els.weightNote.textContent = `Weight last updated ${days} ${
    days === 1 ? 'day' : 'days'
  } ago.`;
}

export function readProfileDraft(els: ProfileEditElements): ProfileDraft {
  return {
    name: els.name.value,
    dateOfBirth: els.dob.value,
    weight: els.weight.value,
    height: els.height.value,
    sex: els.sex.value as Sex,
    restingHr: els.resting.value,
    maxHeartRateOverride: els.maxHrOverride.value,
    vibeTheme: els.vibe.value as VibeTheme,
    calibrationMode: els.calibrationMode.value === 'manual' ? 'manual' : 'auto',
    manualWatts: els.manualWatts.value,
  };
}

export function updateProfilePreview(
  els: ProfileEditElements,
  todayKey: string,
): void {
  const draft = readProfileDraft(els);
  els.avatar.textContent = draft.name.trim()
    ? initialsForName(draft.name)
    : '—';
  els.avatar.className = `profile-avatar profile-avatar-large vibe-${draft.vibeTheme}`;
  els.manualWrap.hidden = draft.calibrationMode !== 'manual';

  const age = ageFromDateOfBirth(draft.dateOfBirth, todayKey);
  const weight = draft.weight.trim() === '' ? undefined : Number(draft.weight);
  const baseline = baselineModerateWatts({
    weightKg: Number.isFinite(weight) ? weight : undefined,
    sex: draft.sex,
  });
  const override = draft.maxHeartRateOverride.trim() === ''
    ? undefined
    : Number(draft.maxHeartRateOverride);
  const maxHr =
    override !== undefined && Number.isFinite(override)
      ? Math.round(override)
      : age !== undefined
        ? 220 - age
        : 220 - PROFILE_CONFIG.defaultAge;

  els.ageNote.textContent =
    age === undefined
      ? `Date of birth sets age and max HR. Baseline ${baseline} W.`
      : `Age ${age} · Max HR ${maxHr} bpm · Baseline ${baseline} W.`;
  els.baseline.textContent = `Based on ${
    Number.isFinite(weight) ? weight : PROFILE_CONFIG.defaultWeightKg
  } kg · ${draft.sex} · ${baseline} W baseline`;
  const manual = draft.manualWatts.trim() === '' ? undefined : Number(draft.manualWatts);
  els.watts.textContent =
    draft.calibrationMode === 'manual'
      ? `${Number.isFinite(manual) ? Math.round(manual as number) : baseline} W manual`
      : `${baseline} W auto`;
}

export function showProfileErrors(
  els: ProfileEditElements,
  errors: string[],
): void {
  els.errors.hidden = errors.length === 0;
  els.errors.textContent = errors.join(' ');
}

export function validateForm(
  els: ProfileEditElements,
  todayKey: string,
): { valid: boolean; errors: string[] } {
  return validateProfileDraft(readProfileDraft(els), todayKey);
}
