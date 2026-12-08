import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ageFromDateOfBirth,
  estimateDateOfBirth,
  parseDateOfBirth,
  resolveAge,
  resolveMaxHeartRate,
} from './age';
import type { Profile } from './types';

function profile(patch: Partial<Profile> = {}): Profile {
  return {
    id: 'p1',
    name: 'Allan',
    vibeTheme: 'blue',
    dateOfBirth: '1988-06-14',
    weightKg: 82,
    heightCm: 180,
    sex: 'male',
    restingHr: 70,
    calibration: { mode: 'auto', autoWatts: 131, samples: [] },
    devices: {},
    heartRatePreference: 'ask',
    workoutHistory: [],
    createdAtEpochMs: 0,
    updatedAtEpochMs: 0,
    ...patch,
  };
}

test('parses strict calendar dates', () => {
  assert.deepEqual(parseDateOfBirth('1988-06-14'), {
    year: 1988,
    month: 6,
    day: 14,
  });
  assert.equal(parseDateOfBirth('1988-6-14'), undefined);
  assert.equal(parseDateOfBirth('1988-02-30'), undefined);
  assert.equal(parseDateOfBirth('2000-02-29')?.day, 29);
  assert.equal(parseDateOfBirth('1900-02-29'), undefined);
});

test('computes age around the birthday and leap day', () => {
  assert.equal(ageFromDateOfBirth('1988-06-14', '2026-06-13'), 37);
  assert.equal(ageFromDateOfBirth('1988-06-14', '2026-06-14'), 38);
  assert.equal(ageFromDateOfBirth('2000-02-29', '2026-02-28'), 25);
  assert.equal(ageFromDateOfBirth('2000-02-29', '2026-03-01'), 26);
  assert.equal(ageFromDateOfBirth('2027-01-01', '2026-12-08'), undefined);
  assert.equal(ageFromDateOfBirth(undefined, '2026-12-08'), undefined);
});

test('estimates a birthday from a legacy age', () => {
  assert.equal(estimateDateOfBirth(35, '2026-12-08'), '1991-12-08');
  assert.equal(estimateDateOfBirth(35, '2028-02-29'), '1993-02-28');
  // Ages outside the HR profile bounds are clamped to 10.
  assert.equal(estimateDateOfBirth(5, '2026-12-08'), '2016-12-08');
});

test('resolves age and max heart rate with fallbacks and overrides', () => {
  assert.equal(resolveAge(profile(), '2026-06-14'), 38);
  assert.equal(resolveAge(profile({ dateOfBirth: undefined }), '2026-06-14'), 35);

  assert.equal(resolveMaxHeartRate(profile(), '2026-06-14'), 182);
  assert.equal(
    resolveMaxHeartRate(profile({ maxHeartRateOverride: 170 }), '2026-06-14'),
    170,
  );
  assert.equal(
    resolveMaxHeartRate(profile({ maxHeartRateOverride: 999 }), '2026-06-14'),
    182,
  );
});
