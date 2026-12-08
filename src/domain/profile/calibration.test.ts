import assert from 'node:assert/strict';
import test from 'node:test';

import {
  baselineModerateWatts,
  effectiveModerateWatts,
  nudgeCalibration,
  normalizeCalibration,
} from './calibration';
import type { Profile } from './types';

function profile(patch: Partial<Profile> = {}): Profile {
  return {
    id: 'p1',
    name: 'Allan',
    vibeTheme: 'blue',
    weightKg: 82,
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

function close(actual: number, expected: number): void {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
}

test('baseline watts use weight and sex and respect bounds', () => {
  assert.equal(baselineModerateWatts({ weightKg: 82, sex: 'male' }), 131);
  assert.equal(baselineModerateWatts({ weightKg: 60, sex: 'female' }), 78);
  assert.equal(baselineModerateWatts({ weightKg: undefined, sex: 'unspecified' }), 109);
  assert.equal(baselineModerateWatts({ weightKg: 10, sex: 'male' }), 50);
  assert.equal(baselineModerateWatts({ weightKg: 300, sex: 'male' }), 250);
});

test('manual watts override auto watts', () => {
  const manual = profile({
    calibration: { mode: 'manual', manualWatts: 160, autoWatts: 131, samples: [] },
  });
  assert.equal(effectiveModerateWatts(manual), 160);
  assert.equal(
    effectiveModerateWatts(
      profile({ calibration: { mode: 'auto', autoWatts: 140, samples: [] } }),
    ),
    140,
  );
});

test('normalization resets empty samples and clamps the auto band', () => {
  const empty = normalizeCalibration(
    profile({ calibration: { mode: 'auto', autoWatts: 999, samples: [] } }),
  );
  assert.equal(empty.autoWatts, 131);

  const clamped = normalizeCalibration(
    profile({ calibration: { mode: 'auto', autoWatts: 999, samples: [150] } }),
  );
  close(clamped.autoWatts, 131 * 1.25);
});

test('auto calibration nudges toward the sample median', () => {
  const base = profile();
  const first = nudgeCalibration(base, 160, 1200);
  assert.deepEqual(first.samples, [160]);
  close(first.autoWatts, 133.9);

  const short = nudgeCalibration(base, 160, 599);
  assert.deepEqual(short.samples, []);

  const manual = profile({
    calibration: { mode: 'manual', manualWatts: 160, autoWatts: 131, samples: [] },
  });
  assert.equal(nudgeCalibration(manual, 200, 1200).samples.length, 0);
});

test('calibration keeps only the latest samples and stays in bounds', () => {
  let current = profile();
  for (let index = 0; index < 15; index += 1) {
    current = { ...current, calibration: nudgeCalibration(current, 200, 1200) };
  }
  assert.equal(current.calibration.samples.length, 10);
  assert.ok(current.calibration.autoWatts <= 250);
  assert.ok(current.calibration.autoWatts <= 131 * 1.25 + 1e-9);
});
