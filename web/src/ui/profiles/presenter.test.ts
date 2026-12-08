import assert from 'node:assert/strict';
import test from 'node:test';

import { createProfile } from '../../../../src/domain/profile/schema';
import type { Profile, WorkoutRecord } from '../../../../src/domain/profile/types';
import {
  profileCardModel,
  profileFormModel,
  profileHeaderModel,
  profileLastRideLabel,
  validateProfileDraft,
  type ProfileDraft,
} from './presenter';

const NOW = Date.UTC(2026, 5, 14, 12);
const TODAY = '2026-06-14';

function record(dateKey: string): WorkoutRecord {
  return {
    id: `w-${dateKey}`,
    profileId: 'p1',
    startedAtEpochMs: NOW,
    endedAtEpochMs: NOW + 1,
    localDateKey: dateKey,
    durationSeconds: 600,
    pointsEarned: 20,
    moderateWattsUsed: 131,
    maxHrUsed: 182,
    restingHrUsed: 70,
    status: 'completed',
    kind: 'free',
    endedReason: 'completed',
    pointsRulesVersion: 1,
  };
}

function profile(patch: Partial<Profile> = {}): Profile {
  const created = createProfile(
    {
      name: 'Allan',
      dateOfBirth: '1988-06-14',
      weightKg: 82,
      heightCm: 180,
      sex: 'male',
    },
    'p1',
    NOW,
  );
  return { ...created, ...patch };
}

function draft(patch: Partial<ProfileDraft> = {}): ProfileDraft {
  return {
    name: 'Allan',
    dateOfBirth: '1988-06-14',
    weight: '82',
    height: '180',
    sex: 'male',
    restingHr: '70',
    maxHeartRateOverride: '',
    vibeTheme: 'blue',
    calibrationMode: 'auto',
    manualWatts: '',
    ...patch,
  };
}

test('profile cards show initials, vibe class, and last-ride recency', () => {
  const today = profileCardModel(
    profile({ workoutHistory: [record(TODAY)] }),
    true,
    TODAY,
  );
  assert.equal(today.initials, 'AL');
  assert.equal(today.vibeClass, 'vibe-blue');
  assert.equal(today.meta, 'Last ride today');
  assert.equal(today.active, true);

  assert.equal(
    profileCardModel(profile({ workoutHistory: [record('2026-06-13')] }), false, TODAY).meta,
    'Last ride yesterday',
  );
  assert.equal(
    profileCardModel(profile({ workoutHistory: [record('2026-06-11')] }), false, TODAY).meta,
    'Last ride 3 days ago',
  );
  assert.equal(profileCardModel(profile(), false, TODAY).meta, 'No rides yet');
});

test('profile form resolves age, max HR, calibration, and labels', () => {
  const model = profileFormModel(profile(), TODAY);
  assert.equal(model.age, 38);
  assert.equal(model.maxHr, 182);
  assert.equal(model.baselineWatts, 131);
  assert.equal(model.effectiveWatts, 131);
  assert.equal(model.weightLabel, '82 kg');
  assert.equal(model.heightLabel, '180 cm');
  assert.equal(model.calibrationMode, 'auto');
});

test('profile header row exposes name and initials', () => {
  assert.deepEqual(profileHeaderModel(profile()), {
    name: 'Allan',
    initials: 'AL',
    vibeClass: 'vibe-blue',
  });
  assert.equal(
    profileLastRideLabel(profile({ workoutHistory: [record(TODAY)] }), TODAY),
    'Last ride today',
  );
});

test('profile draft validation catches required and ranged fields', () => {
  assert.equal(validateProfileDraft(draft(), TODAY).valid, true);

  assert.equal(validateProfileDraft(draft({ name: '   ' }), TODAY).valid, false);
  assert.equal(
    validateProfileDraft(draft({ dateOfBirth: '2026-13-01' }), TODAY).valid,
    false,
  );
  assert.equal(
    validateProfileDraft(draft({ dateOfBirth: '2027-01-01' }), TODAY).valid,
    false,
  );
  assert.equal(validateProfileDraft(draft({ weight: '10' }), TODAY).valid, false);
  assert.equal(validateProfileDraft(draft({ height: '300' }), TODAY).valid, false);
  assert.equal(
    validateProfileDraft(draft({ restingHr: '200' }), TODAY).valid,
    false,
  );
  assert.equal(
    validateProfileDraft(
      draft({ maxHeartRateOverride: '999' }),
      TODAY,
    ).valid,
    false,
  );
  assert.equal(
    validateProfileDraft(
      draft({ calibrationMode: 'manual', manualWatts: '' }),
      TODAY,
    ).valid,
    false,
  );
  assert.equal(
    validateProfileDraft(
      draft({ calibrationMode: 'manual', manualWatts: '150' }),
      TODAY,
    ).valid,
    true,
  );
});
