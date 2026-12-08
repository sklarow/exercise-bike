import assert from 'node:assert/strict';
import test from 'node:test';

import type { DashboardSummary, DaySummary } from '../../../../src/domain/dashboard/summary';
import type { Profile, WorkoutRecord } from '../../../../src/domain/profile/types';
import {
  chartModel,
  dateLabel,
  dayDetailModel,
  formatActiveTime,
  formatMovePoints,
  kpiModel,
  longDateLabel,
  profileInitials,
  recentWorkoutModels,
  todayRingModel,
  vibeClass,
  weightReminderModel,
} from './presenter';

const NOW = Date.UTC(2026, 11, 8, 12);

function record(patch: Partial<WorkoutRecord> = {}): WorkoutRecord {
  return {
    id: 'w1',
    profileId: 'p1',
    startedAtEpochMs: NOW,
    endedAtEpochMs: NOW + 1,
    localDateKey: '2026-12-08',
    durationSeconds: 1458,
    pointsEarned: 38,
    moderateWattsUsed: 131,
    maxHrUsed: 182,
    restingHrUsed: 70,
    avgWatts: 142,
    avgBpm: 128,
    status: 'completed',
    kind: 'program',
    endedReason: 'completed',
    programName: 'Neon Flow',
    pointsRulesVersion: 1,
    ...patch,
  };
}

function day(patch: Partial<DaySummary> = {}): DaySummary {
  return {
    dateKey: '2026-12-08',
    points: 42,
    activeSeconds: 1440,
    workouts: 2,
    ...patch,
  };
}

test('formats move points and active time', () => {
  assert.equal(formatMovePoints(42), '42');
  assert.equal(formatMovePoints(42.5), '42.5');
  assert.equal(formatActiveTime(0), '0s');
  assert.equal(formatActiveTime(59), '59s');
  assert.equal(formatActiveTime(1800), '30m');
  assert.equal(formatActiveTime(3660), '1h 1m');
  assert.equal(formatActiveTime(7200), '2h');
});

test('today ring caps the visual arc but reports overflow', () => {
  const normal = todayRingModel(42);
  assert.equal(normal.percent, 42);
  assert.equal(normal.dashOffset, 58);
  assert.equal(normal.overflow, 0);
  assert.equal(normal.ariaNow, 42);
  assert.equal(normal.valueText, '42 of 100 Move Points');
  assert.equal(normal.reached, false);

  const over = todayRingModel(135);
  assert.equal(over.percent, 100);
  assert.equal(over.dashOffset, 0);
  assert.equal(over.overflow, 35);
  assert.equal(over.ariaNow, 100);
  assert.equal(over.valueText, '135 of 100 Move Points');
  assert.equal(over.reached, true);
});

test('date labels use local day keys and today/yesterday names', () => {
  assert.equal(dateLabel('2026-12-08'), 'Dec 8');
  assert.equal(dateLabel('2026-12-08', '2026-12-08'), 'Today');
  assert.equal(dateLabel('2026-12-07', '2026-12-08'), 'Yesterday');
  assert.equal(longDateLabel('2026-12-08'), 'Tue, Dec 8');
});

test('chart model zero-fills, scales to the goal, and finds the best day', () => {
  const days = [
    day({ dateKey: '2026-12-06', points: 0, activeSeconds: 0, workouts: 0 }),
    day({ dateKey: '2026-12-07', points: 20, activeSeconds: 600, workouts: 1 }),
    day({ dateKey: '2026-12-08', points: 42 }),
  ];
  const chart = chartModel(days, '2026-12-08');
  assert.equal(chart.yMax, 100);
  assert.equal(chart.goalPercent, 100);
  assert.deepEqual(chart.days.map((item) => item.points), [0, 20, 42]);
  assert.deepEqual(
    chart.days.map((item) => item.heightPercent),
    [0, 20, 42],
  );
  assert.equal(chart.days[2].isToday, true);
  assert.equal(chart.days[2].shortLabel, 'Today');
  assert.equal(chart.average, 62 / 3);
  assert.equal(chart.best?.points, 42);
  assert.match(chart.days[2].ariaLabel, /42 of 100 Move Points/);
  assert.equal(dayDetailModel(days[2]), '42 pts · 24m · 2 workouts');
});

test('KPI model formats streak, points, active time, and rides', () => {
  const summary: DashboardSummary = {
    todayKey: '2026-12-08',
    today: day(),
    days: [],
    streakDays: 5,
    points30: 684,
    activeSeconds30: 40800,
    rides30: 18,
  };
  assert.deepEqual(kpiModel(summary), {
    streak: '5 days',
    points: '684 pts',
    active: '11h 20m',
    rides: '18',
  });
});

test('recent workout rows expose date, name, points, and stopped state', () => {
  const rows = recentWorkoutModels(
    [
      record(),
      record({
        id: 'w2',
        programName: undefined,
        endedReason: 'stopped',
        pointsEarned: 9,
        durationSeconds: 492,
        localDateKey: '2026-12-07',
      }),
    ],
    '2026-12-08',
  );
  assert.equal(rows[0].dateLabel, 'Today');
  assert.equal(rows[0].name, 'Neon Flow');
  assert.equal(rows[0].points, '38 pts');
  assert.equal(rows[0].duration, '24:18');
  assert.equal(rows[0].meta, '142 W · 128 bpm');
  assert.equal(rows[0].stoppedEarly, false);
  assert.equal(rows[1].dateLabel, 'Yesterday');
  assert.equal(rows[1].name, 'Free ride');
  assert.equal(rows[1].points, '9 pts');
  assert.equal(rows[1].stoppedEarly, true);
});

test('weight reminder reports due state and last update age', () => {
  const profile: Profile = {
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
    lastWeightUpdatedAtEpochMs: NOW - 16 * 86_400_000,
    createdAtEpochMs: 0,
    updatedAtEpochMs: 0,
  };
  const due = weightReminderModel(profile, NOW);
  assert.equal(due.due, true);
  assert.match(due.detail, /16 days/);

  const snoozed = {
    ...profile,
    weightReminderSnoozedUntilEpochMs: NOW + 86_400_000,
  };
  assert.equal(weightReminderModel(snoozed, NOW).due, false);
});

test('profile initials and vibe classes are token-keyed', () => {
  assert.equal(profileInitials('Allan Sklarow'), 'AS');
  assert.equal(vibeClass('violet'), 'vibe-violet');
});
