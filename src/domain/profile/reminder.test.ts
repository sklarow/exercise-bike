import assert from 'node:assert/strict';
import test from 'node:test';

import { MILLISECONDS_PER_DAY } from '../../config/profile.config';
import { isWeightReminderDue, nextWeightSnoozeUntil } from './reminder';
import type { Profile } from './types';

const NOW = Date.UTC(2026, 11, 8, 12);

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
    lastWeightUpdatedAtEpochMs: NOW - 14 * MILLISECONDS_PER_DAY,
    createdAtEpochMs: 0,
    updatedAtEpochMs: 0,
    ...patch,
  };
}

test('weight check-ins are due after fourteen days or when missing', () => {
  assert.equal(
    isWeightReminderDue(
      profile({ lastWeightUpdatedAtEpochMs: NOW - 13 * MILLISECONDS_PER_DAY }),
      NOW,
    ),
    false,
  );
  assert.equal(isWeightReminderDue(profile(), NOW), true);
  assert.equal(
    isWeightReminderDue(profile({ lastWeightUpdatedAtEpochMs: undefined }), NOW),
    true,
  );
  assert.equal(isWeightReminderDue(profile({ weightKg: undefined }), NOW), true);
});

test('snooze hides the reminder for three days', () => {
  const snoozed = profile({
    weightReminderSnoozedUntilEpochMs: nextWeightSnoozeUntil(NOW),
  });
  assert.equal(isWeightReminderDue(snoozed, NOW), false);
  assert.equal(
    isWeightReminderDue(snoozed, NOW + 3 * MILLISECONDS_PER_DAY + 1),
    true,
  );
});
