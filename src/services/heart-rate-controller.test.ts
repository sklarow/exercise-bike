import assert from 'node:assert/strict';
import test from 'node:test';

import type { HeartRateMeasurement } from '../domain/heart-rate/types';
import type {
  HeartRateConnectionInfo,
  HeartRateEvent,
  HeartRateSource,
} from '../ports/heart-rate-source';
import { FakeClock } from './fake-clock';
import {
  HeartRateController,
  type HeartRateControllerHandlers,
} from './heart-rate-controller';

class FakeHeartRateSource implements HeartRateSource {
  private readonly listeners = new Set<(event: HeartRateEvent) => void>();
  connectCalls = 0;
  disconnectCalls = 0;
  active = false;
  connectError?: Error;
  info: HeartRateConnectionInfo = {
    deviceId: 'hr-1',
    deviceName: 'Polar H9',
    sensorLocation: 'Chest',
  };

  async connect(): Promise<HeartRateConnectionInfo> {
    this.connectCalls += 1;
    if (this.connectError) throw this.connectError;
    this.active = true;
    return this.info;
  }

  disconnect(): void {
    this.disconnectCalls += 1;
    this.active = false;
  }

  subscribe(listener: (event: HeartRateEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: HeartRateEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}

function sample(
  overrides: Partial<HeartRateMeasurement> = {},
): HeartRateMeasurement {
  return {
    flags: 0,
    bpm: 72,
    contact: 'contact',
    rrIntervalsMs: [],
    ...overrides,
  };
}

function makeHandlers(): {
  state: {
    states: string[];
    samples: HeartRateMeasurement[];
    batteries: number[];
    disconnects: number;
    diagnostics: string[];
    errors: Error[];
  };
  handlers: HeartRateControllerHandlers;
} {
  const state = {
    states: [] as string[],
    samples: [] as HeartRateMeasurement[],
    batteries: [] as number[],
    disconnects: 0,
    diagnostics: [] as string[],
    errors: [] as Error[],
  };
  return {
    state,
    handlers: {
      onStateChange: (next) => state.states.push(next),
      onSample: (next) => state.samples.push(next),
      onBattery: (level) => state.batteries.push(level),
      onDisconnected: () => {
        state.disconnects += 1;
      },
      onDiagnostic: (message) => state.diagnostics.push(message),
      onError: (error) => state.errors.push(error),
    },
  };
}

test('connects the strap and reports lifecycle state', async () => {
  const clock = new FakeClock();
  const { state, handlers } = makeHandlers();
  const controller = new HeartRateController(clock, handlers);
  const source = new FakeHeartRateSource();

  const info = await controller.connect(source);

  assert.equal(info.deviceName, 'Polar H9');
  assert.equal(controller.isConnected, true);
  assert.equal(controller.connectionState, 'connected');
  assert.deepEqual(state.states, ['connecting', 'connected']);
});

test('returns a fresh in-contact bpm and expires stale samples', async () => {
  const clock = new FakeClock();
  const controller = new HeartRateController(clock);
  const source = new FakeHeartRateSource();
  await controller.connect(source);

  source.emit({ type: 'sample', sample: sample({ bpm: 72 }) });
  assert.equal(controller.bpm(), 72);

  clock.advance(2_999);
  assert.equal(controller.bpm(), 72);
  clock.advance(2);
  assert.equal(controller.bpm(), undefined);
});

test('drops no-contact samples but accepts unsupported contact', async () => {
  const clock = new FakeClock();
  const controller = new HeartRateController(clock);
  const source = new FakeHeartRateSource();
  await controller.connect(source);

  source.emit({
    type: 'sample',
    sample: sample({ contact: 'no-contact' }),
  });
  assert.equal(controller.bpm(), undefined);

  source.emit({
    type: 'sample',
    sample: sample({ contact: 'unsupported', bpm: 88 }),
  });
  assert.equal(controller.bpm(), 88);
});

test('filters implausible bpm values and rounds valid readings', async () => {
  const clock = new FakeClock();
  const controller = new HeartRateController(clock);
  const source = new FakeHeartRateSource();
  await controller.connect(source);

  for (const bpm of [0, 14, 256, Number.NaN]) {
    source.emit({ type: 'sample', sample: sample({ bpm }) });
    assert.equal(controller.bpm(), undefined, `bpm ${bpm}`);
  }

  source.emit({ type: 'sample', sample: sample({ bpm: 15 }) });
  assert.equal(controller.bpm(), 15);
  source.emit({ type: 'sample', sample: sample({ bpm: 255 }) });
  assert.equal(controller.bpm(), 255);
  source.emit({ type: 'sample', sample: sample({ bpm: 72.6 }) });
  assert.equal(controller.bpm(), 73);
});

test('a strap disconnect is local and unsubscribes', async () => {
  const clock = new FakeClock();
  const { state, handlers } = makeHandlers();
  const controller = new HeartRateController(clock, handlers);
  const source = new FakeHeartRateSource();
  await controller.connect(source);
  source.emit({ type: 'sample', sample: sample() });

  source.emit({ type: 'disconnected' });

  assert.equal(controller.isConnected, false);
  assert.equal(controller.bpm(), undefined);
  assert.equal(state.disconnects, 1);
  assert.equal(source.disconnectCalls, 1);
  assert.equal(state.samples.length, 1);
});

test('manual disconnect releases the source and reconnect swaps it', async () => {
  const clock = new FakeClock();
  const { state, handlers } = makeHandlers();
  const controller = new HeartRateController(clock, handlers);
  const first = new FakeHeartRateSource();
  await controller.connect(first);

  controller.disconnect();
  assert.equal(first.disconnectCalls, 1);
  assert.equal(controller.connectionState, 'disconnected');
  assert.equal(state.disconnects, 0);

  const second = new FakeHeartRateSource();
  await controller.connect(second);
  assert.equal(controller.isConnected, true);
  assert.equal(second.connectCalls, 1);
});

test('connect failures clean up and leave the controller disconnected', async () => {
  const clock = new FakeClock();
  const controller = new HeartRateController(clock);
  const source = new FakeHeartRateSource();
  source.connectError = new Error('GATT connect failed');

  await assert.rejects(controller.connect(source), /GATT connect failed/);
  assert.equal(controller.connectionState, 'disconnected');
  assert.equal(controller.bpm(), undefined);
  assert.equal(source.disconnectCalls, 1);
});

test('routes battery, diagnostic, and error events', async () => {
  const clock = new FakeClock();
  const { state, handlers } = makeHandlers();
  const controller = new HeartRateController(clock, handlers);
  const source = new FakeHeartRateSource();
  await controller.connect(source);

  source.emit({ type: 'battery', level: 91 });
  source.emit({ type: 'diagnostic', message: 'Battery unavailable' });
  const error = new Error('notification failed');
  source.emit({ type: 'error', error, fatal: false });

  assert.deepEqual(state.batteries, [91]);
  assert.deepEqual(state.diagnostics, ['Battery unavailable']);
  assert.deepEqual(state.errors, [error]);
});
