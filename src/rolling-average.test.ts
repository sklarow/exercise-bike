import assert from 'node:assert/strict';
import test from 'node:test';

import { RollingAverage } from './rolling-average';

test('averages samples inside the window', () => {
  const average = new RollingAverage(3000);
  average.push(65, 0);
  average.push(70, 1000);
  average.push(63, 2000);
  assert.equal(average.value(), 66);
});

test('expires samples older than the window', () => {
  const average = new RollingAverage(3000);
  average.push(60, 0);
  average.push(70, 1000);
  average.push(80, 4001);
  assert.equal(average.value(), 80);
});

test('returns undefined without samples and after reset', () => {
  const average = new RollingAverage(3000);
  assert.equal(average.value(), undefined);
  average.push(70, 0);
  assert.equal(average.value(), 70);
  average.reset();
  assert.equal(average.value(), undefined);
});

test('ignores non-finite readings', () => {
  const average = new RollingAverage(3000);
  average.push(Number.NaN, 0);
  average.push(70, 1000);
  assert.equal(average.value(), 70);
});
