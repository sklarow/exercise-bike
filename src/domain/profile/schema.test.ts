import assert from 'node:assert/strict';
import test from 'node:test';

import { PROFILE_CONFIG } from '../../config/profile.config';
import {
  createProfile,
  createProfileDocumentFromLegacy,
  initialsForName,
  patchProfile,
  sanitizeProfileDocument,
  withWorkout,
} from './schema';
import type { Profile, WorkoutRecord } from './types';

const NOW = Date.UTC(2026, 11, 8, 12);
const TODAY = '2026-12-08';

function record(index: number, profileId: string): WorkoutRecord {
  return {
    id: `w${index}`,
    profileId,
    startedAtEpochMs: NOW - 1000,
    endedAtEpochMs: NOW,
    localDateKey: TODAY,
    durationSeconds: 1200,
    pointsEarned: 40,
    moderateWattsUsed: 131,
    maxHrUsed: 182,
    restingHrUsed: 70,
    avgWatts: 160,
    status: 'completed',
    kind: 'free',
    endedReason: 'completed',
    pointsRulesVersion: 1,
  };
}

test('initials come from the first two words or first two letters', () => {
  assert.equal(initialsForName('Allan Sklarow'), 'AS');
  assert.equal(initialsForName('Maya'), 'MA');
  assert.equal(initialsForName('  Ravi  Kumar  '), 'RK');
  assert.equal(initialsForName(''), '?');
});

test('creates a profile with normalized biometrics and calibration', () => {
  const profile = createProfile(
    {
      name: '  Allan  ',
      dateOfBirth: '1988-06-14',
      weightKg: 82,
      heightCm: 180,
      sex: 'male',
      restingHr: 70,
    },
    'p1',
    NOW,
  );
  assert.equal(profile.name, 'Allan');
  assert.equal(profile.dateOfBirth, '1988-06-14');
  assert.equal(profile.weightKg, 82);
  assert.equal(profile.calibration.autoWatts, 131);
  assert.equal(profile.lastWeightUpdatedAtEpochMs, NOW);
  assert.equal(profile.heartRatePreference, 'ask');
});

test('migrates legacy age and device IDs into the first profile', () => {
  const document = createProfileDocumentFromLegacy(
    { age: 35, bikeDeviceId: 'bike-1', heartRateDeviceId: 'hr-1' },
    NOW,
    'p1',
    TODAY,
  );
  assert.equal(document.profiles.length, 1);
  assert.equal(document.activeProfileId, 'p1');
  const profile = document.profiles[0];
  assert.equal(profile.name, 'Rider');
  assert.equal(profile.dateOfBirth, '1991-12-08');
  assert.equal(profile.dateOfBirthEstimated, true);
  assert.equal(profile.devices.bikeId, 'bike-1');
  assert.equal(profile.devices.heartRateId, 'hr-1');
});

test('empty legacy data produces an empty picker document', () => {
  const document = createProfileDocumentFromLegacy(undefined, NOW, 'p1', TODAY);
  assert.deepEqual(document, {
    version: 1,
    activeProfileId: null,
    profiles: [],
  });
});

test('sanitizes malformed documents and workout records', () => {
  const document = sanitizeProfileDocument(
    {
      version: 1,
      activeProfileId: 'missing',
      profiles: [
        {
          id: 'p1',
          name: 'Allan',
          sex: 'male',
          weightKg: 82,
          restingHr: 70,
          calibration: { mode: 'auto', autoWatts: 131, samples: [] },
          devices: {},
          workoutHistory: [
            record(1, 'p1'),
            { id: 'bad', profileId: 'p1' },
          ],
          createdAtEpochMs: NOW,
          updatedAtEpochMs: NOW,
        },
        { id: 'p1', name: 'Duplicate' },
      ],
    },
    NOW,
  );
  assert.ok(document);
  assert.equal(document.activeProfileId, 'p1');
  assert.equal(document.profiles.length, 1);
  assert.equal(document.profiles[0].workoutHistory.length, 1);
});

test('patches weight, clears values, and normalizes calibration', () => {
  const profile = createProfile(
    { name: 'Allan', weightKg: 82, sex: 'male' },
    'p1',
    NOW,
  );
  const updated = patchProfile(
    profile,
    { weightKg: 88, heightCm: 180, maxHeartRateOverride: 170 },
    NOW + 1,
  );
  assert.equal(updated.weightKg, 88);
  assert.equal(updated.lastWeightUpdatedAtEpochMs, NOW + 1);
  assert.equal(updated.maxHeartRateOverride, 170);

  const cleared = patchProfile(
    updated,
    { weightKg: null, dateOfBirth: null, maxHeartRateOverride: null },
    NOW + 2,
  );
  assert.equal(cleared.weightKg, undefined);
  assert.equal(cleared.dateOfBirth, undefined);
  assert.equal(cleared.maxHeartRateOverride, undefined);
  assert.equal(cleared.lastWeightUpdatedAtEpochMs, undefined);
});

test('workouts append, cap history, and nudge calibration', () => {
  let profile: Profile = createProfile(
    { name: 'Allan', weightKg: 82, sex: 'male' },
    'p1',
    NOW,
  );
  for (let index = 0; index < PROFILE_CONFIG.historyLimit + 2; index += 1) {
    profile = withWorkout(profile, record(index, profile.id));
  }
  assert.equal(profile.workoutHistory.length, PROFILE_CONFIG.historyLimit);
  assert.equal(profile.workoutHistory.at(-1)?.id, `w${PROFILE_CONFIG.historyLimit + 1}`);
  assert.equal(profile.calibration.samples.length, 10);
  assert.ok(profile.calibration.autoWatts > 131);
});
