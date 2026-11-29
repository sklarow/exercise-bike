import assert from 'node:assert/strict';
import test from 'node:test';

import type { BikeState } from '../domain/telemetry/types';
import { FakeClock } from './fake-clock';
import { SessionTracker } from './session-tracker';

function raw(patch: Partial<BikeState>): BikeState {
  return { lastUpdate: 0, packetCount: 1, ...patch };
}

test('smooths cadence and speed without hiding session values', () => {
  const clock = new FakeClock();
  const tracker = new SessionTracker(clock);
  tracker.ingest(
    raw({ instantaneousCadence: 60, instantaneousSpeed: 20, elapsedTime: 10 }),
  );
  clock.advance(500);
  const snapshot = tracker.ingest(
    raw({ instantaneousCadence: 80, instantaneousSpeed: 30, elapsedTime: 10 }),
  );

  assert.equal(snapshot.bike.instantaneousCadence, 70);
  assert.equal(snapshot.bike.instantaneousSpeed, 25);
  assert.equal(snapshot.bike.elapsedTime, 10);
});

test('reset offsets make counters session-relative and preserve elapsed', () => {
  const clock = new FakeClock();
  const tracker = new SessionTracker(clock);
  const initial = raw({
    elapsedTime: 100,
    totalDistance: 1000,
    totalEnergy: 50,
  });
  tracker.ingest(initial);

  const reset = tracker.resetStats(initial);
  assert.ok(reset);
  assert.equal(reset.bike.elapsedTime, 100);
  assert.equal(reset.bike.totalDistance, 0);
  assert.equal(reset.bike.totalEnergy, 0);

  const later = tracker.ingest(
    raw({ elapsedTime: 150, totalDistance: 1200, totalEnergy: 55 }),
  );
  assert.equal(later.bike.elapsedTime, 150);
  assert.equal(later.bike.totalDistance, 200);
  assert.equal(later.bike.totalEnergy, 5);
});

test('device counter rollover clears offsets', () => {
  const clock = new FakeClock();
  const tracker = new SessionTracker(clock);
  const initial = raw({
    elapsedTime: 100,
    totalDistance: 1000,
    totalEnergy: 50,
  });
  tracker.ingest(initial);
  tracker.resetStats(initial);

  const rolled = tracker.ingest(
    raw({ elapsedTime: 20, totalDistance: 30, totalEnergy: 4 }),
  );
  assert.equal(rolled.bike.elapsedTime, 20);
  assert.equal(rolled.bike.totalDistance, 30);
  assert.equal(rolled.bike.totalEnergy, 4);
});

test('reset with elapsed zeroes the race clock and clears averages', () => {
  const clock = new FakeClock();
  const tracker = new SessionTracker(clock);
  const current = raw({
    elapsedTime: 100,
    totalDistance: 1000,
    totalEnergy: 50,
    instantaneousCadence: 80,
  });
  tracker.ingest(current);
  clock.advance(500);
  tracker.ingest(raw({ ...current, instantaneousCadence: 60 }));

  const reset = tracker.resetStats(current, true);
  assert.ok(reset);
  assert.equal(reset.bike.elapsedTime, 0);
  assert.equal(reset.bike.totalDistance, 0);
  assert.equal(reset.bike.totalEnergy, 0);
  assert.equal(reset.averages.cadence, undefined);
});

test('clear forgets offsets and rolling history', () => {
  const clock = new FakeClock();
  const tracker = new SessionTracker(clock);
  tracker.ingest(raw({ totalDistance: 500, instantaneousCadence: 60 }));
  clock.advance(100);
  tracker.ingest(raw({ totalDistance: 600, instantaneousCadence: 90 }));

  tracker.resetAverages();
  tracker.clear();
  const snapshot = tracker.ingest(
    raw({ totalDistance: 25, instantaneousCadence: 70 }),
  );
  assert.equal(snapshot.bike.totalDistance, 25);
  assert.equal(snapshot.bike.instantaneousCadence, 70);
});
