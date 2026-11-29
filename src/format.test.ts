import assert from 'node:assert/strict';
import test from 'node:test';

import { CADENCE_HIIT, NEON_FLOW } from './domain/workout';
import { formatDuration } from './format/duration';
import { clamp, clamp01, linearFade, smoothstep } from './format/numeric';
import { compareRange } from './format/range';
import {
  inTargetWindow,
  targetCredit,
  targetStatus,
} from './format/target-window';
import {
  formatEffort,
  formatResistanceTarget,
  formatRpm,
} from './format/workout';

test('formats durations consistently', () => {
  assert.equal(formatDuration(undefined), '-');
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(59.9), '0:59');
  assert.equal(formatDuration(61), '1:01');
  assert.equal(formatDuration(3661), '1:01:01');
});

test('numeric helpers clamp and ease without platform dependencies', () => {
  assert.equal(clamp(11, 0, 10), 10);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp01(0.4), 0.4);
  assert.equal(smoothstep(0, 1, 0.5), 0.5);
  assert.equal(linearFade(5, 10), 0.5);
  assert.equal(linearFade(10, 10), 0);
});

test('target windows share open-max and near-miss semantics', () => {
  const closed = { min: 80, max: 90 };
  const open = { min: 100, max: 110, openMax: true };
  assert.equal(targetStatus(85, closed), 'on');
  assert.equal(targetStatus(91, closed), 'above');
  assert.equal(targetStatus(105, open), 'on');
  assert.equal(targetStatus(130, open), 'on');
  assert.equal(targetStatus(95, open), 'below');
  assert.equal(inTargetWindow(85, closed), true);
  assert.equal(targetCredit(95, closed, 10), 0.5);
  assert.equal(targetCredit(100, closed, 10), 0);
  assert.equal(compareRange(105, open.min, open.max, true), 'on');
});

test('workout formatters expose display-only text', () => {
  assert.equal(formatRpm(CADENCE_HIIT.phases[0]), '80–90 rpm');
  assert.equal(formatEffort(CADENCE_HIIT.phases[0]), '3–4/10');
  assert.equal(
    formatResistanceTarget(CADENCE_HIIT.phases[0]),
    '30–40',
  );
  assert.equal(formatResistanceTarget(NEON_FLOW.phases[0]), '30');
});
