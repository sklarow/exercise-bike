import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CADENCE_HIIT,
  compareRange,
  formatEffort,
  formatRpm,
  phaseAt,
  programDuration,
  resistanceBand,
  rpmBand,
} from './program';

test('program totals and phase composition', () => {
  assert.equal(programDuration(CADENCE_HIIT), 600);
  assert.equal(CADENCE_HIIT.phases.length, 9);
  assert.equal(CADENCE_HIIT.phases.filter((phase) => phase.kind === 'interval').length, 4);
  assert.equal(CADENCE_HIIT.phases.filter((phase) => phase.kind === 'recovery').length, 3);
});

test('phaseAt hits the boundaries exactly', () => {
  const start = phaseAt(CADENCE_HIIT, 0);
  assert.equal(start?.phase.id, 'warmup');
  assert.equal(start?.phaseElapsed, 0);

  const warmupEnd = phaseAt(CADENCE_HIIT, 119.9);
  assert.equal(warmupEnd?.phase.id, 'warmup');

  const intervalStart = phaseAt(CADENCE_HIIT, 120);
  assert.equal(intervalStart?.phase.id, 'interval-1');
  assert.equal(intervalStart?.phaseElapsed, 0);
  assert.equal(intervalStart?.totalRemaining, 480);

  assert.equal(phaseAt(CADENCE_HIIT, 179.9)?.phase.id, 'interval-1');
  assert.equal(phaseAt(CADENCE_HIIT, 180)?.phase.id, 'recovery-1');
  assert.equal(phaseAt(CADENCE_HIIT, 599.9)?.phase.id, 'cooldown');
  assert.equal(phaseAt(CADENCE_HIIT, 600), null);
});

test('effort maps to the resistance bands', () => {
  const bands = CADENCE_HIIT.phases.map((phase) => resistanceBand(phase));
  assert.deepEqual(bands, [
    [30, 40],
    [75, 85],
    [35, 45],
    [80, 90],
    [35, 45],
    [85, 95],
    [35, 45],
    [90, 100],
    [15, 25],
  ]);
});

test('cadence bands respect the open sprint max', () => {
  const sprint = CADENCE_HIIT.phases[7];
  assert.deepEqual(rpmBand(sprint, 130), [100, 130]);
  assert.equal(formatRpm(sprint), '100–110+ rpm');
});

test('range comparisons include the open max', () => {
  assert.equal(compareRange(60, 65, 75), 'below');
  assert.equal(compareRange(70, 65, 75), 'on');
  assert.equal(compareRange(80, 65, 75), 'above');
  assert.equal(compareRange(112, 100, 110, false), 'above');
  assert.equal(compareRange(112, 100, 110, true), 'on');
});

test('effort labels match the program table', () => {
  assert.equal(formatEffort(CADENCE_HIIT.phases[0]), '3–4/10');
  assert.equal(formatEffort(CADENCE_HIIT.phases[1]), '8/10');
  assert.equal(formatEffort(CADENCE_HIIT.phases[3]), '8.5/10');
  assert.equal(formatEffort(CADENCE_HIIT.phases[8]), '2/10');
});
