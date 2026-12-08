import assert from 'node:assert/strict';
import test from 'node:test';

import type { WorkoutRecord } from '../profile/types';
import {
  activeStreak,
  addDaysToDateKey,
  buildDashboardSummary,
  dayKeysEndingAt,
  recentWorkouts,
  summarizeDay,
  summarizeDays,
} from './summary';

const TODAY = '2026-12-08';

function record(
  id: string,
  dateKey: string,
  patch: Partial<WorkoutRecord> = {},
): WorkoutRecord {
  return {
    id,
    profileId: 'p1',
    startedAtEpochMs: 0,
    endedAtEpochMs: 1,
    localDateKey: dateKey,
    durationSeconds: 600,
    pointsEarned: 20,
    moderateWattsUsed: 100,
    maxHrUsed: 185,
    restingHrUsed: 70,
    status: 'completed',
    kind: 'free',
    endedReason: 'completed',
    pointsRulesVersion: 1,
    ...patch,
  };
}

test('date keys roll across month and year boundaries', () => {
  assert.equal(addDaysToDateKey('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysToDateKey('2026-03-01', -1), '2026-02-28');
  assert.equal(addDaysToDateKey('2028-03-01', -1), '2028-02-29');
  assert.deepEqual(dayKeysEndingAt('2026-01-02', 3), [
    '2025-12-31',
    '2026-01-01',
    '2026-01-02',
  ]);
});

test('summarizes a day and zero-fills the rolling window', () => {
  const records = [
    record('w1', TODAY, { pointsEarned: 30, durationSeconds: 1200 }),
    record('w2', TODAY, { pointsEarned: 10, durationSeconds: 600 }),
    record('w3', '2026-11-01', { pointsEarned: 100 }),
  ];
  assert.deepEqual(summarizeDay(records, TODAY), {
    dateKey: TODAY,
    points: 40,
    activeSeconds: 1800,
    workouts: 2,
  });
  const days = summarizeDays(records, TODAY, 3);
  assert.equal(days.length, 3);
  assert.deepEqual(days.map((day) => day.points), [0, 0, 40]);
});

test('streak counts any active day and tolerates an empty today', () => {
  const records = [
    record('w1', TODAY, { durationSeconds: 0 }),
    record('w2', '2026-12-07'),
    record('w3', '2026-12-06'),
    record('w4', '2026-12-05'),
  ];
  assert.equal(activeStreak(records, TODAY), 3);
  assert.equal(activeStreak(records, TODAY, true), 4);

  const todayActive = [...records, record('w5', TODAY)];
  assert.equal(activeStreak(todayActive, TODAY), 4);
});

test('dashboard summary includes live points and KPI totals', () => {
  const records = [
    record('w1', TODAY, { pointsEarned: 30, durationSeconds: 1200 }),
    record('w2', '2026-12-07', { pointsEarned: 50, durationSeconds: 1800 }),
  ];
  const summary = buildDashboardSummary(records, TODAY, {
    dateKey: TODAY,
    points: 5,
    activeSeconds: 120,
  });
  assert.equal(summary.today.points, 35);
  assert.equal(summary.today.activeSeconds, 1320);
  assert.equal(summary.today.workouts, 1);
  assert.equal(summary.streakDays, 2);
  assert.equal(summary.points30, 85);
  assert.equal(summary.activeSeconds30, 3120);
  assert.equal(summary.rides30, 2);
});

test('recent workouts are newest first', () => {
  const records = [
    record('old', '2026-12-01', { endedAtEpochMs: 10 }),
    record('new', '2026-12-08', { endedAtEpochMs: 20 }),
    record('mid', '2026-12-05', { endedAtEpochMs: 15 }),
  ];
  assert.deepEqual(
    recentWorkouts(records, 2).map((item) => item.id),
    ['new', 'mid'],
  );
});
