import assert from 'node:assert/strict';
import test from 'node:test';

import {
  heartRateReserveFactor,
  hasActiveEffort,
  moveIntensity,
  movePointsForSeconds,
  powerFactor,
} from './scoring';
import type { MoveIntensityInput } from './types';

const BASE: MoveIntensityInput = {
  restingHr: 70,
  maxHr: 190,
  moderateWatts: 100,
  activity: 'riding',
};

function close(actual: number, expected: number): void {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
}

test('both sensors share the intensity evenly', () => {
  const result = moveIntensity({ ...BASE, watts: 100, bpm: 130 });
  close(result.intensity, 1);
  assert.equal(result.source, 'both');

  close(powerFactor(100, 100) ?? 0, 1);
  close(heartRateReserveFactor(130, 70, 190) ?? 0, 1);
});

test('both sensors clamp low and high', () => {
  const low = moveIntensity({
    ...BASE,
    watts: 0,
    bpm: 70,
    cadenceRpm: 80,
  });
  close(low.intensity, 0.25);

  const high = moveIntensity({ ...BASE, watts: 500, bpm: 200 });
  close(high.intensity, 2.5);
});

test('watts-only uses the power factor', () => {
  close(moveIntensity({ ...BASE, watts: 100 }).intensity, 1);
  close(moveIntensity({ ...BASE, watts: 50 }).intensity, 0.5);
  close(moveIntensity({ ...BASE, watts: 20 }).intensity, 0.25);
  close(moveIntensity({ ...BASE, watts: 250 }).intensity, 2.5);
  assert.equal(moveIntensity({ ...BASE, watts: 100 }).source, 'watts');
});

test('bpm-only uses the HRR factor', () => {
  close(moveIntensity({ ...BASE, bpm: 130 }).intensity, 1);
  close(moveIntensity({ ...BASE, bpm: 70 }).intensity, 0.4);
  close(moveIntensity({ ...BASE, bpm: 190 }).intensity, 1.6);
  assert.equal(moveIntensity({ ...BASE, bpm: 130 }).source, 'bpm');
});

test('cadence-only falls back to light or steady spin', () => {
  close(moveIntensity({ ...BASE, cadenceRpm: 80 }).intensity, 1);
  close(moveIntensity({ ...BASE, cadenceRpm: 40 }).intensity, 0.75);
  const result = moveIntensity({ ...BASE, cadenceRpm: 80 });
  assert.equal(result.source, 'cadence');
});

test('pause, idle, and no active effort earn zero', () => {
  assert.equal(
    moveIntensity({ ...BASE, watts: 200, bpm: 160, paused: true }).source,
    'paused',
  );
  assert.equal(
    moveIntensity({ ...BASE, watts: 200, bpm: 160, activity: 'idle' }).intensity,
    0,
  );
  assert.equal(moveIntensity({ ...BASE }).intensity, 0);
  assert.equal(hasActiveEffort({ ...BASE, cadenceRpm: 0.4 }), false);
});

test('coasting with low watts and no cadence earns zero', () => {
  const result = moveIntensity({ ...BASE, watts: 10, cadenceRpm: 5 });
  assert.equal(result.intensity, 0);
  assert.equal(result.source, 'coast');

  close(
    moveIntensity({ ...BASE, watts: 10, cadenceRpm: 80 }).intensity,
    0.25,
  );
});

test('heart-rate guard treats an invalid range as unavailable', () => {
  assert.equal(heartRateReserveFactor(100, 70, 70), undefined);
  const result = moveIntensity({
    ...BASE,
    watts: 100,
    bpm: 100,
    restingHr: 70,
    maxHr: 70,
  });
  close(result.intensity, 1);
  assert.equal(result.source, 'watts');
});

test('power factor falls back when the baseline is invalid', () => {
  close(powerFactor(100, 0) ?? 0, 1);
  close(powerFactor(150, Number.NaN) ?? 0, 1.5);
  assert.equal(powerFactor(undefined, 100), undefined);
});

test('points accrue at two per minute at intensity one', () => {
  close(movePointsForSeconds(1, 60), 2);
  close(movePointsForSeconds(1, 3000), 100);
  close(movePointsForSeconds(2.5, 60), 5);
  close(movePointsForSeconds(0.75, 5), 0.125);
  assert.equal(movePointsForSeconds(1, 0), 0);
  assert.equal(movePointsForSeconds(Number.NaN, 60), 0);
});
