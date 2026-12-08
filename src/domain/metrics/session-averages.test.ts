import assert from 'node:assert/strict';
import test from 'node:test';

import { SessionAverages } from './session-averages';

const EPSILON = 1e-9;

function close(actual: number | undefined, expected: number): void {
  assert.ok(actual !== undefined && Math.abs(actual - expected) <= EPSILON);
}

test('averages metrics by time between samples', () => {
  const averages = new SessionAverages();
  averages.sample({ cadence: 60, resistance: 40, speedKmh: 20 }, 0);
  averages.sample({ cadence: 80, resistance: 60, speedKmh: 30 }, 1000);
  averages.sample({ cadence: 40, resistance: 20, speedKmh: 10 }, 3000);

  const value = averages.value();
  close(value.cadence, 160 / 3);
  close(value.resistance, 100 / 3);
  close(value.speedKmh, 50 / 3);
});

test('averages power alongside the other metrics', () => {
  const averages = new SessionAverages();
  averages.sample({ power: 100 }, 0);
  averages.sample({ power: 200 }, 1000);
  averages.sample({ power: 300 }, 3000);
  close(averages.value().power, 800 / 3);
});

test('heart-rate time only counts when a reading exists', () => {
  const averages = new SessionAverages();
  averages.sample({ heartRate: 100 }, 0);
  averages.sample({}, 1000);
  averages.sample({ heartRate: 120 }, 2000);
  averages.sample({ heartRate: 100 }, 3000);

  close(averages.value().heartRate, 110);
});

test('kcal per hour uses accumulated energy over sample time', () => {
  const averages = new SessionAverages();
  averages.sample({ energyKcal: 0 }, 0);
  averages.sample({ energyKcal: 1 }, 1000);
  averages.sample({ energyKcal: 2 }, 2000);

  close(averages.value().kcalPerHour, 3600);
});

test('skips long packet gaps', () => {
  const averages = new SessionAverages();
  averages.sample({ cadence: 60 }, 0);
  averages.sample({ cadence: 80 }, 2500);

  assert.equal(averages.value().cadence, undefined);
});

test('reset clears the session and ignores non-finite samples', () => {
  const averages = new SessionAverages();
  averages.sample({ cadence: 60 }, 0);
  averages.sample({ cadence: Number.NaN }, 1000);
  averages.sample({ cadence: 80 }, 2000);
  close(averages.value().cadence, 80);

  averages.reset();
  const value = averages.value();
  assert.equal(value.cadence, undefined);
  assert.equal(value.heartRate, undefined);
  assert.equal(value.kcalPerHour, undefined);
});
