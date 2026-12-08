import assert from 'node:assert/strict';
import test from 'node:test';

import { MOVE_POINTS_CONFIG } from '../config/move-points.config';
import type { WorkoutRecord } from '../domain/profile/types';
import type { BikeState } from '../domain/telemetry/types';
import { ExerciseTracker, type ExerciseSessionView } from './exercise-tracker';
import { FakeClock } from './fake-clock';
import { FakeWallClock } from './fake-wall-clock';
import type { SessionSnapshot } from './session-tracker';

const WALL = new FakeWallClock(Date.UTC(2026, 5, 14, 12));

function bike(patch: Partial<BikeState> = {}): BikeState {
  return {
    instantaneousPower: 100,
    instantaneousCadence: 80,
    instantaneousSpeed: 20,
    heartRate: 130,
    totalDistance: 100,
    lastUpdate: 0,
    packetCount: 1,
    ...patch,
  };
}

function snapshot(patch: Partial<BikeState> = {}): SessionSnapshot {
  return { bike: bike(patch), averages: {} };
}

function setup() {
  const clock = new FakeClock();
  const completed: WorkoutRecord[] = [];
  const changes: Array<ExerciseSessionView | null> = [];
  let nextId = 0;
  const tracker = new ExerciseTracker(
    clock,
    WALL,
    () => {
      nextId += 1;
      return `w${nextId}`;
    },
    {
      onCompleted: (record) => completed.push(record),
      onChange: (view) => changes.push(view),
    },
  );
  tracker.setProfile({
    profileId: 'p1',
    maxHr: 190,
    restingHr: 70,
    moderateWatts: 100,
  });
  tracker.setContext({ activity: 'riding', paused: false });
  return { clock, tracker, completed, changes };
}

function ride(
  clock: FakeClock,
  tracker: ExerciseTracker,
  seconds: number,
  patch: Partial<BikeState> = {},
): void {
  for (let index = 0; index < seconds; index += 1) {
    tracker.observe(snapshot(patch));
    clock.advance(1000);
  }
}

test('accrues real-second points and finishes with stats', () => {
  const { clock, tracker, completed } = setup();
  ride(clock, tracker, 60);
  assert.ok(tracker.view());
  assert.equal(tracker.view()?.points, 2);

  const record = tracker.finishFreeRide();
  assert.ok(record);
  assert.equal(record.pointsEarned, 2);
  assert.equal(record.durationSeconds, 60);
  assert.equal(record.kind, 'free');
  assert.equal(record.endedReason, 'completed');
  assert.equal(record.avgWatts, 100);
  assert.equal(record.maxWatts, 100);
  assert.equal(record.avgBpm, 130);
  assert.equal(record.maxBpm, 130);
  assert.equal(record.avgCadenceRpm, 80);
  assert.equal(record.distanceKm, 0.1);
  assert.equal(record.moderateWattsUsed, 100);
  assert.equal(record.maxHrUsed, 190);
  assert.equal(record.restingHrUsed, 70);
  assert.deepEqual(completed, [record]);
  assert.equal(tracker.view(), null);
});

test('discards sessions shorter than the minimum', () => {
  const { clock, tracker, completed } = setup();
  ride(clock, tracker, 10);
  assert.equal(tracker.finishFreeRide(), undefined);
  assert.equal(completed.length, 0);
  assert.equal(tracker.view(), null);
});

test('settles the pending interval so a full 30 seconds saves', () => {
  const { clock, tracker, completed } = setup();
  ride(clock, tracker, 29);
  clock.advance(700);
  tracker.observe(snapshot());
  const record = tracker.finishFreeRide();
  assert.ok(record);
  assert.equal(record.durationSeconds, 30);
  assert.equal(completed.length, 1);
});

test('still discards rides clearly below 30 active seconds', () => {
  const { clock, tracker, completed } = setup();
  ride(clock, tracker, 28);
  clock.advance(1400);
  tracker.observe(snapshot());
  assert.equal(tracker.finishFreeRide(), undefined);
  assert.equal(completed.length, 0);
});

test('discard drops a session without saving', () => {
  const { clock, tracker, completed } = setup();
  ride(clock, tracker, 40);
  tracker.discard();
  assert.equal(tracker.view(), null);
  assert.equal(completed.length, 0);
});

test('pausing stops points until resumed', () => {
  const { clock, tracker } = setup();
  ride(clock, tracker, 10);
  const before = tracker.view()?.points ?? 0;
  tracker.setContext({ activity: 'riding', paused: true });
  ride(clock, tracker, 10);
  assert.equal(tracker.view()?.points, before);
  assert.equal(tracker.view()?.status, 'paused');

  tracker.setContext({ activity: 'riding', paused: false });
  ride(clock, tracker, 10);
  assert.ok((tracker.view()?.points ?? 0) > before);
});

test('free rides auto-save after the idle window', () => {
  const { clock, tracker, completed } = setup();
  ride(clock, tracker, 31);
  tracker.setContext({ activity: 'idle', paused: false });
  clock.advance(MOVE_POINTS_CONFIG.freeRideIdleMs);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].endedReason, 'idle');
  assert.equal(tracker.view(), null);
});

test('completed programs save even when short', () => {
  const { clock, tracker, completed } = setup();
  tracker.programStarted({ id: 'prog', name: 'Test program' });
  tracker.observe(snapshot());
  clock.advance(1000);
  const record = tracker.programFinished();
  assert.ok(record);
  assert.equal(record.kind, 'program');
  assert.equal(record.programId, 'prog');
  assert.equal(record.programName, 'Test program');
  assert.equal(record.endedReason, 'completed');
  assert.equal(completed.length, 1);
});

test('program stop can save or discard', () => {
  const { clock, tracker, completed } = setup();
  tracker.programStarted({ id: 'prog', name: 'Test program' });
  ride(clock, tracker, 40);
  const saved = tracker.stopProgram(true);
  assert.ok(saved);
  assert.equal(saved.endedReason, 'stopped');
  assert.equal(completed.length, 1);

  tracker.programStarted({ id: 'prog-2', name: 'Another' });
  ride(clock, tracker, 40);
  assert.equal(tracker.stopProgram(false), undefined);
  assert.equal(completed.length, 1);
});

test('starting a program finalizes an active free ride', () => {
  const { clock, tracker, completed } = setup();
  ride(clock, tracker, 40);
  tracker.programStarted({ id: 'prog', name: 'Test program' });
  assert.equal(completed.length, 1);
  assert.equal(completed[0].kind, 'free');
  assert.equal(tracker.view(), null);

  ride(clock, tracker, 40);
  assert.equal(tracker.view()?.kind, 'program');
});

test('disconnect and pagehide finish the session', () => {
  const { clock, tracker, completed } = setup();
  ride(clock, tracker, 40);
  const record = tracker.end('disconnect');
  assert.ok(record);
  assert.equal(record.endedReason, 'disconnect');
  assert.equal(completed.length, 1);
});

test('reset finalizes a free ride and clears the live session', () => {
  const { clock, tracker, completed } = setup();
  ride(clock, tracker, 40);
  const record = tracker.resetFreeRide();
  assert.ok(record);
  assert.equal(record.endedReason, 'reset');
  assert.equal(completed.length, 1);
  assert.equal(tracker.view(), null);
});

test('watts-only and no-heart-rate sessions still score', () => {
  const { clock, tracker } = setup();
  ride(clock, tracker, 60, { heartRate: undefined });
  const record = tracker.finishFreeRide();
  assert.ok(record);
  assert.equal(record.avgBpm, undefined);
  assert.equal(record.maxBpm, undefined);
  assert.equal(record.pointsEarned, 2);
});

test('without an active profile no session starts', () => {
  const clock = new FakeClock();
  const tracker = new ExerciseTracker(clock, WALL, () => 'w1');
  tracker.setContext({ activity: 'riding', paused: false });
  tracker.observe(snapshot());
  clock.advance(60_000);
  assert.equal(tracker.view(), null);
});
