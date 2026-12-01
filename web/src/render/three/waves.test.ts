import assert from 'node:assert/strict';
import test from 'node:test';

import { TELEMETRY_CONFIG } from '../../../../src/config/telemetry.config';
import { RIDE_RENDER_CONFIG } from '../../config/render.config';
import { resolveWaveSource, SunriseWaves } from './waves';

const CONFIG = { travelSeconds: 1, maxWaves: 3 };

function active(s: number): number[] {
  return Array.from(s).filter((value) => value >= 0);
}

function wrap(waves: SunriseWaves, dt = 0.01): Float32Array {
  waves.update(dt, 'heartRate', 0.9);
  return waves.update(dt, 'heartRate', 0.05);
}

test('heart rate takes priority over cadence', () => {
  assert.equal(resolveWaveSource(140, 90), 'heartRate');
  assert.equal(resolveWaveSource(0, 90), 'cadence');
  assert.equal(resolveWaveSource(undefined, 90), 'cadence');
  assert.equal(resolveWaveSource(Number.NaN, 90), 'cadence');
});

test('cadence only creates waves above the activity threshold', () => {
  assert.equal(
    resolveWaveSource(undefined, TELEMETRY_CONFIG.activityCadenceRpm),
    'none',
  );
  assert.equal(
    resolveWaveSource(
      undefined,
      TELEMETRY_CONFIG.activityCadenceRpm + 0.01,
    ),
    'cadence',
  );
  assert.equal(resolveWaveSource(undefined, Number.NaN), 'none');
  assert.equal(resolveWaveSource(undefined, Number.POSITIVE_INFINITY), 'none');
});

test('an idle rider leaves every wave slot empty', () => {
  const waves = new SunriseWaves(CONFIG);
  waves.update(0.1, 'none', 0.9);
  waves.update(0.1, 'none', 0.05);
  assert.deepEqual(active(waves.progress), []);
});

test('a beat spawns one wave and it advances with time', () => {
  const waves = new SunriseWaves(CONFIG);
  waves.update(0.1, 'heartRate', 0.9);
  assert.deepEqual(active(waves.progress), []);

  waves.update(0.1, 'heartRate', 0.05);
  assert.equal(active(waves.progress).length, 1);
  assert.ok(Math.abs(active(waves.progress)[0] - 0.1) < 1e-6);

  waves.update(0.3, 'heartRate', 0.35);
  assert.ok(Math.abs(active(waves.progress)[0] - 0.4) < 1e-6);
});

test('waves disappear after their travel time', () => {
  const waves = new SunriseWaves(CONFIG);
  wrap(waves, 0);
  waves.update(0.99, 'heartRate', 0.5);
  assert.equal(active(waves.progress).length, 1);
  waves.update(0.02, 'heartRate', 0.52);
  assert.deepEqual(active(waves.progress), []);
});

test('the wave buffer caps and reuses its oldest slot', () => {
  const waves = new SunriseWaves(CONFIG);
  wrap(waves);
  wrap(waves);
  wrap(waves);
  assert.equal(active(waves.progress).length, 3);

  wrap(waves);
  const values = active(waves.progress);
  assert.equal(values.length, 3);
  assert.ok(Math.min(...values) < 0.02);
});

test('reset clears every slot and the beat phase', () => {
  const waves = new SunriseWaves(CONFIG);
  wrap(waves);
  assert.equal(active(waves.progress).length, 1);
  waves.reset();
  assert.deepEqual(active(waves.progress), []);
  waves.update(0.1, 'heartRate', 0.05);
  assert.deepEqual(active(waves.progress), []);
});

test('render config wave bounds stay within the sky budget', () => {
  const waves = RIDE_RENDER_CONFIG.sunriseWaves;
  assert.ok(waves.travelSeconds > 0);
  assert.ok(Number.isInteger(waves.maxWaves));
  assert.ok(waves.maxWaves > 0);
  assert.ok(waves.maxWaves <= 8);
  assert.ok(waves.maxHeight > 0);
  assert.ok(waves.maxHeight < 1);
  assert.ok(waves.bandWidth > 0);
  assert.ok(waves.coreWidth > 0);
  assert.ok(waves.coreWidth < waves.bandWidth);
  assert.ok(waves.bandStrength > 0);
  assert.ok(waves.coreStrength > 0);
  assert.ok(waves.frequency > 0);
  assert.ok(waves.amplitude >= 0);
});
