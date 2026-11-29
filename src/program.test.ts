import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CADENCE_HIIT,
  NEON_FLOW,
  compareRange,
  exactResistanceOnTarget,
  formatEffort,
  formatResistanceTarget,
  formatRpm,
  phaseAt,
  phaseAtDistance,
  programDistance,
  programDuration,
  programLength,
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

test('the distance program has varied ten-metre segments totalling 2.5 km', () => {
  assert.equal(NEON_FLOW.metric, 'distance');
  assert.equal(programDistance(NEON_FLOW), 2500);
  assert.equal(programLength(NEON_FLOW), 2500);
  assert.deepEqual(
    NEON_FLOW.phases.map((phase) => phase.distanceM),
    [400, 300, 800, 200, 300, 300, 200],
  );
  assert.ok(NEON_FLOW.phases.every((phase) => phase.distanceM % 10 === 0));
});

test('phaseAtDistance hits distance boundaries exactly', () => {
  const start = phaseAtDistance(NEON_FLOW, 0);
  assert.equal(start?.phase.id, 'segment-warmup');
  assert.equal(start?.phaseElapsed, 0);
  assert.equal(start?.totalRemaining, 2500);

  assert.equal(phaseAtDistance(NEON_FLOW, 399.9)?.phase.id, 'segment-warmup');
  const rolling = phaseAtDistance(NEON_FLOW, 400);
  assert.equal(rolling?.phase.id, 'segment-rolling');
  assert.equal(rolling?.phaseElapsed, 0);
  assert.equal(rolling?.totalRemaining, 2100);

  assert.equal(phaseAtDistance(NEON_FLOW, 700)?.phase.id, 'segment-climb-1');
  assert.equal(phaseAtDistance(NEON_FLOW, 1500)?.phase.id, 'segment-recover');
  assert.equal(phaseAtDistance(NEON_FLOW, 1700)?.phase.id, 'segment-power');
  assert.equal(phaseAtDistance(NEON_FLOW, 2000)?.phase.id, 'segment-cruise');
  assert.equal(phaseAtDistance(NEON_FLOW, 2300)?.phase.id, 'segment-cooldown');
  assert.equal(phaseAtDistance(NEON_FLOW, 2499.9)?.phase.id, 'segment-cooldown');
  assert.equal(phaseAtDistance(NEON_FLOW, 2500), null);
  assert.equal(phaseAtDistance(NEON_FLOW, Number.NaN), null);
  assert.equal(phaseAtDistance(NEON_FLOW, -1), null);
});

test('distance phases use exact resistance targets', () => {
  const first = NEON_FLOW.phases[0];
  assert.equal(formatResistanceTarget(first), '30');
  assert.equal(exactResistanceOnTarget(first, 30), true);
  assert.equal(exactResistanceOnTarget(first, 29), false);
  assert.equal(exactResistanceOnTarget(first, 31), false);
  assert.equal(exactResistanceOnTarget(first, 30.4), true);
  assert.equal(exactResistanceOnTarget(first, undefined), false);
  assert.equal(exactResistanceOnTarget(first, Number.NaN), false);
  assert.equal(formatResistanceTarget(CADENCE_HIIT.phases[0]), '30–40');
});
