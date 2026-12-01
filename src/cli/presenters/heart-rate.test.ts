import assert from 'node:assert/strict';
import test from 'node:test';

import type { HeartRateMeasurement } from '../../domain/heart-rate/types';
import {
  presentHeartRateJson,
  presentHeartRateLine,
  presentHeartRateStopped,
} from './heart-rate';

const NOW = Date.UTC(2026, 11, 1, 12, 0, 0, 123);
const PACKET = new Uint8Array([0x16, 132, 0x00, 0x04]);

const sample: HeartRateMeasurement = {
  flags: 0x16,
  bpm: 132,
  contact: 'contact',
  rrIntervalsMs: [1000, 806.640625],
  energyExpendedKj: 45,
};

test('formats human-readable heart-rate lines with optional raw hex', () => {
  const line = presentHeartRateLine(NOW, sample);
  assert.match(line, /^\[\d{2}:\d{2}:\d{2}\.\d\] {2}132 bpm {2}contact/);
  assert.ok(line.includes('RR 1000.0, 806.6 ms'));
  assert.ok(line.includes('energy 45 kJ'));
  assert.ok(!line.includes('[16840004]'));

  assert.ok(
    presentHeartRateLine(NOW, sample, PACKET).endsWith('[16840004]'),
  );
});

test('formats contact states and JSON samples', () => {
  assert.match(
    presentHeartRateLine(NOW, { ...sample, contact: 'no-contact' }),
    /no contact/,
  );
  assert.match(
    presentHeartRateLine(NOW, { ...sample, contact: 'unsupported' }),
    /contact n\/a/,
  );

  const parsed = JSON.parse(
    presentHeartRateJson(NOW, sample, PACKET),
  ) as Record<string, unknown>;
  assert.equal(parsed.bpm, 132);
  assert.equal(parsed.contact, 'contact');
  assert.deepEqual(parsed.rrIntervalsMs, [1000, 806.640625]);
  assert.equal(parsed.energyExpendedKj, 45);
  assert.equal(parsed.flags, 0x16);
  assert.equal(parsed.raw, '16840004');
});

test('formats stop summaries', () => {
  assert.equal(
    presentHeartRateStopped('sigint', 3, 0),
    'Stopped after 3 sample(s).',
  );
  assert.equal(
    presentHeartRateStopped('disconnect', 5, 2),
    'Stopped (strap disconnected) after 5 sample(s), 2 decode failure(s).',
  );
});
