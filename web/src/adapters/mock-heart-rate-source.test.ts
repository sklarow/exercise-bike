import assert from 'node:assert/strict';
import test from 'node:test';

import type { HeartRateEvent } from '../../../src/ports/heart-rate-source';
import { FakeClock } from '../../../src/services/fake-clock';
import { MockHeartRateSource } from './mock-heart-rate-source';
import { MockTelemetrySource } from './mock-source';

function collect(source: MockHeartRateSource): HeartRateEvent[] {
  const events: HeartRateEvent[] = [];
  source.subscribe((event) => events.push(event));
  return events;
}

test('emits 1 Hz contact samples from shared simulation inputs', async () => {
  const clock = new FakeClock();
  const controls = new MockTelemetrySource(clock);
  const source = new MockHeartRateSource(controls, clock);
  const events = collect(source);

  await source.connect();
  assert.equal(events[0]?.type, 'battery');

  clock.advance(1_000);
  const sample = events.find((event) => event.type === 'sample');
  assert.ok(sample && sample.type === 'sample');
  if (sample?.type !== 'sample') return;
  assert.equal(sample.sample.bpm, 120);
  assert.equal(sample.sample.contact, 'contact');

  controls.setInputs({ strapConnected: false });
  clock.advance(1_000);
  const last = events.at(-1);
  assert.ok(last && last.type === 'sample');
  if (last?.type !== 'sample') return;
  assert.equal(last.sample.contact, 'no-contact');

  source.disconnect();
  const count = events.length;
  clock.advance(2_000);
  assert.equal(events.length, count);
});

test('never emits bike telemetry events', async () => {
  const clock = new FakeClock();
  const controls = new MockTelemetrySource(clock);
  const source = new MockHeartRateSource(controls, clock);
  const events = collect(source);

  await source.connect();
  clock.advance(2_000);

  for (const event of events) {
    assert.ok(event.type === 'sample' || event.type === 'battery');
  }
  source.disconnect();
});
