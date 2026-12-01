import assert from 'node:assert/strict';
import test from 'node:test';

import type { BikeState } from '../../domain/telemetry/types';
import {
  formatTimestamp,
  presentDecodeFailure,
  presentLiveJson,
  presentLiveLine,
  presentStopped,
} from './live';

const NOW = Date.UTC(2026, 0, 1, 12, 0, 0, 123);

const state: BikeState = {
  instantaneousCadence: 68,
  instantaneousPower: 107,
  totalDistance: 246,
  resistanceLevel: 53,
  totalEnergy: 4,
  lastUpdate: NOW,
  packetCount: 1,
};

const packet = new Uint8Array([0xde, 0xad]);

test('formats a local centisecond timestamp', () => {
  assert.match(formatTimestamp(NOW), /^\d{2}:\d{2}:\d{2}\.\d$/);
});

test('formats plain live lines with optional raw hex', () => {
  const plain = presentLiveLine(NOW, state);
  assert.match(plain, /^\[\d{2}:\d{2}:\d{2}\.\d\] {2}/);
  assert.ok(plain.includes('68 rpm'));
  assert.ok(plain.includes('246 m'));
  assert.ok(!plain.includes('[dead]'));

  const withRaw = presentLiveLine(NOW, state, packet);
  assert.ok(withRaw.endsWith('   [dead]'));
});

test('formats JSON live lines with flags, state, and raw hex', () => {
  const line = presentLiveJson(NOW, 0x01f5, state, packet);
  const parsed = JSON.parse(line) as Record<string, unknown>;
  assert.equal(parsed.time, new Date(NOW).toISOString());
  assert.equal(parsed.flags, '0x01f5');
  assert.equal(parsed.instantaneousCadence, 68);
  assert.equal(parsed.totalDistance, 246);
  assert.equal(parsed.raw, 'dead');
});

test('formats decode failures', () => {
  assert.match(
    presentDecodeFailure(NOW, 'packet truncated', packet),
    /^\[\d{2}:\d{2}:\d{2}\.\d\] {2}decode failed: packet truncated \(raw dead\)$/,
  );
});

test('formats stop summaries', () => {
  assert.equal(
    presentStopped('sigint', 3, 0),
    'Stopped after 3 notification(s).',
  );
  assert.equal(
    presentStopped('disconnect', 5, 2),
    'Stopped (bike disconnected) after 5 notification(s), 2 decode failure(s).',
  );
});
