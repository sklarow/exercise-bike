import assert from 'node:assert/strict';
import test from 'node:test';

import { FakeClock } from '../../../src/services/fake-clock';
import type { TelemetryEvent } from '../../../src/ports/telemetry-source';
import { MockTelemetrySource } from './mock-source';

test('emits normalized activity and accumulating counters', async () => {
  const clock = new FakeClock();
  const source = new MockTelemetrySource(clock);
  const events: TelemetryEvent[] = [];
  source.subscribe((event) => events.push(event));
  await source.connect();
  clock.advance(200);

  const sample = events.at(-1);
  assert.equal(sample?.type, 'data');
  if (sample?.type !== 'data') return;
  assert.equal(sample.activity, 'riding');
  assert.equal(sample.data.instantaneousCadence, 72);
  assert.ok((sample.data.totalDistance ?? 0) > 0);
  source.disconnect();
});

test('pedaling off emits idle with zero cadence and power', async () => {
  const clock = new FakeClock();
  const source = new MockTelemetrySource(clock);
  const events: TelemetryEvent[] = [];
  source.subscribe((event) => events.push(event));
  await source.connect();
  clock.advance(100);
  source.setInputs({ pedaling: false });
  clock.advance(100);

  const sample = events.at(-1);
  assert.equal(sample?.type, 'data');
  if (sample?.type !== 'data') return;
  assert.equal(sample.activity, 'idle');
  assert.equal(sample.data.instantaneousCadence, 0);
  assert.equal(sample.data.instantaneousPower, 0);
  source.disconnect();
});

test('auto vary updates controls and no-heart-rate clears the field', async () => {
  const clock = new FakeClock();
  const source = new MockTelemetrySource(clock);
  const events: TelemetryEvent[] = [];
  source.subscribe((event) => events.push(event));
  await source.connect();
  source.setInputs({ autoVary: true });
  clock.advance(500);
  const auto = source.getInputs();
  assert.notEqual(auto.cadenceRpm, 72);

  source.setInputs({ autoVary: false, heartRateConnected: false });
  clock.advance(100);
  const sample = events.at(-1);
  assert.equal(sample?.type, 'data');
  if (sample?.type !== 'data') return;
  assert.deepEqual(sample.clear, ['heartRate']);
  assert.equal(sample.data.heartRate, undefined);
  source.disconnect();
});
