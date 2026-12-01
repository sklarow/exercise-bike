import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveHeartRate } from './heart-rate';
import type { StrapViewState, ViewState } from './types';

function state(overrides: Partial<ViewState> = {}): ViewState {
  return {
    connection: 'connected',
    activity: 'unknown',
    mode: 'ride',
    maxHeartRate: 190,
    ...overrides,
  };
}

function strap(
  overrides: Partial<StrapViewState> = {},
): StrapViewState {
  return { connection: 'connected', ...overrides };
}

test('uses bike HR when the bike is connected', () => {
  assert.deepEqual(
    resolveHeartRate(
      state({
        bike: { heartRate: 120, lastUpdate: 0, packetCount: 1 },
        heartRateOrigin: 'bike',
      }),
    ),
    { bpm: 120, origin: 'bike' },
  );
});

test('keeps the merged strap origin from the bike snapshot', () => {
  assert.deepEqual(
    resolveHeartRate(
      state({
        bike: { heartRate: 130, lastUpdate: 0, packetCount: 1 },
        heartRateOrigin: 'strap',
      }),
    ),
    { bpm: 130, origin: 'strap' },
  );
});

test('shows a live strap reading when the bike has no HR', () => {
  assert.deepEqual(
    resolveHeartRate(
      state({
        bike: { lastUpdate: 0, packetCount: 1 },
        strap: strap({ bpm: 90 }),
      }),
    ),
    { bpm: 90, origin: 'strap' },
  );
});

test('prefers the strap over stale bike HR after a disconnect', () => {
  assert.deepEqual(
    resolveHeartRate(
      state({
        connection: 'disconnected',
        bike: { heartRate: 100, lastUpdate: 0, packetCount: 1 },
        strap: strap({ bpm: 82 }),
      }),
    ),
    { bpm: 82, origin: 'strap' },
  );
});

test('returns nothing when neither source has a reading', () => {
  assert.deepEqual(resolveHeartRate(state()), {});
  assert.deepEqual(
    resolveHeartRate(
      state({ strap: strap({ bpm: undefined }) }),
    ),
    {},
  );
  assert.deepEqual(
    resolveHeartRate(
      state({
        connection: 'disconnected',
        bike: { heartRate: 100, lastUpdate: 0, packetCount: 1 },
      }),
    ),
    {},
  );
});
