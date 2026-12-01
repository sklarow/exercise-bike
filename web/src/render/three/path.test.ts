import assert from 'node:assert/strict';
import test from 'node:test';

import { formatMilestone, lateral, pathTangentX, pathX } from './path';

test('path starts at the origin and repeats every loop', () => {
  assert.equal(pathX(0), 0);
  assert.ok(Math.abs(pathX(1000) - pathX(0)) < 1e-9);
});

test('lateral normal is unit length and perpendicular to the path', () => {
  for (const z of [0, 150, 999, 1500]) {
    const normal = lateral(z);
    assert.ok(Math.abs(Math.hypot(normal.x, normal.z) - 1) < 1e-12);
    const dot = pathTangentX(z) * normal.x + 1 * normal.z;
    assert.ok(Math.abs(dot) < 1e-12);
  }
});

test('formats milestone labels in metres and kilometres', () => {
  assert.equal(formatMilestone(0), '0 m');
  assert.equal(formatMilestone(500), '500 m');
  assert.equal(formatMilestone(999), '999 m');
  assert.equal(formatMilestone(1000), '1 km');
  assert.equal(formatMilestone(1500), '1.5 km');
  assert.equal(formatMilestone(2500), '2.5 km');
  assert.equal(formatMilestone(3000), '3 km');
});
