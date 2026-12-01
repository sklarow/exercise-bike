import assert from 'node:assert/strict';
import test from 'node:test';

import { RideMotion, type RideMotionConfig } from './motion';

const CONFIG: RideMotionConfig = {
  speedAccelTau: 0.3,
  speedBrakeTau: 0.6,
  cadenceAccelTau: 0.35,
  cadenceBrakeTau: 0.7,
  distanceCatchupTau: 1.5,
  distanceSnap: 30,
  catchupMinSpeed: 0.5,
  gradeTau: 1.2,
  reducedMotionScale: 0.15,
};

function close(actual: number, expected: number): void {
  assert.ok(
    Math.abs(actual - expected) < 1e-9,
    `expected ${expected}, got ${actual}`,
  );
}

test('eases speed and cadence toward their targets', () => {
  const motion = new RideMotion(CONFIG);
  motion.setMotion(36, 90);
  motion.update(0.3);

  close(motion.speed, 36 * (1 - Math.exp(-1)));
  close(motion.cadence, 90 * (1 - Math.exp(-0.3 / 0.35)));
});

test('uses a slower tau when slowing down', () => {
  const motion = new RideMotion(CONFIG);
  motion.setMotion(36, 0);
  motion.update(10);
  close(motion.speed, 36);

  motion.setMotion(0, 0);
  motion.update(0.6);
  close(motion.speed, 36 * Math.exp(-1));
});

test('advances distance from smoothed speed when unmeasured', () => {
  const motion = new RideMotion(CONFIG);
  motion.setMotion(36, 0);
  motion.update(1);

  close(motion.distance, (motion.speed / 3.6) * 1);
});

test('reduced motion scales only the distance step', () => {
  const normal = new RideMotion(CONFIG);
  const reduced = new RideMotion(CONFIG);
  reduced.setReducedMotion(true);

  normal.setMotion(36, 0);
  reduced.setMotion(36, 0);
  normal.update(1);
  reduced.update(1);

  close(normal.speed, reduced.speed);
  close(reduced.distance, normal.distance * CONFIG.reducedMotionScale);
});

test('snaps to a large measured distance jump', () => {
  const motion = new RideMotion(CONFIG);
  motion.setMotion(0, 0, 100);
  motion.update(0.05);
  close(motion.distance, 100);
});

test('catches up toward a measured distance once moving', () => {
  const motion = new RideMotion(CONFIG);
  motion.setMotion(36, 0, 10);
  motion.update(0.3);

  const step = (motion.speed / 3.6) * 0.3;
  assert.ok(motion.distance > step, 'distance should include catch-up');
  assert.ok(motion.distance < 10, 'distance should not overshoot the target');
});

test('eases grade toward its visual target', () => {
  const motion = new RideMotion(CONFIG);
  motion.setGrade(1.25);
  motion.update(1.2);
  close(motion.grade, 1.25 * (1 - Math.exp(-1)));
});

test('ignores non-finite inputs', () => {
  const motion = new RideMotion(CONFIG);
  motion.setMotion(Number.NaN, Number.POSITIVE_INFINITY, Number.NaN);
  motion.setGrade(Number.NaN);
  motion.update(0.3);

  close(motion.speed, 0);
  close(motion.cadence, 0);
  close(motion.grade, 0);
  close(motion.distance, 0);
});

test('reset drops targets but lets display values ease down', () => {
  const motion = new RideMotion(CONFIG);
  motion.setMotion(36, 0);
  motion.update(10);

  motion.reset();
  motion.update(10);
  assert.ok(motion.speed < 0.01);
});
