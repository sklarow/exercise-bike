import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  TelemetryConnectionInfo,
  TelemetryEvent,
  TelemetrySource,
} from '../ports/telemetry-source';
import { FakeClock } from './fake-clock';
import { SessionTracker } from './session-tracker';
import {
  TelemetryController,
  type TelemetryControllerHandlers,
} from './telemetry-controller';

class FakeSource implements TelemetrySource {
  private readonly listeners = new Set<(event: TelemetryEvent) => void>();
  connectCalls = 0;
  disconnectCalls = 0;
  active = false;

  async connect(): Promise<TelemetryConnectionInfo> {
    this.connectCalls += 1;
    this.active = true;
    return { deviceId: 'fake', deviceName: 'Fake bike' };
  }

  disconnect(): void {
    this.disconnectCalls += 1;
    this.active = false;
  }

  subscribe(listener: (event: TelemetryEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: TelemetryEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}

function makeHandlers() {
  return {
    snapshots: [] as {
      cadence?: number;
      speed?: number;
      heartRate?: number;
    }[],
    activities: [] as string[],
    batteries: [] as number[],
    disconnects: 0,
    diagnostics: [] as string[],
    errors: [] as Error[],
  } satisfies Record<string, unknown> & {
    snapshots: { cadence?: number; speed?: number; heartRate?: number }[];
    activities: string[];
    batteries: number[];
    disconnects: number;
    diagnostics: string[];
    errors: Error[];
  };
}

function controllerFor(
  handlers: TelemetryControllerHandlers,
  clock = new FakeClock(),
): { controller: TelemetryController; tracker: SessionTracker; clock: FakeClock } {
  const tracker = new SessionTracker(clock);
  return {
    controller: new TelemetryController(tracker, handlers),
    tracker,
    clock,
  };
}

test('merges data events into one session snapshot', async () => {
  const clock = new FakeClock();
  const state = makeHandlers();
  const { controller } = controllerFor(
    {
      onSnapshot: (snapshot) => {
        state.snapshots.push({
          cadence: snapshot.bike.instantaneousCadence,
          speed: snapshot.bike.instantaneousSpeed,
          heartRate: snapshot.bike.heartRate,
        });
      },
      onActivity: (activity) => state.activities.push(activity),
      onBattery: (level) => state.batteries.push(level),
      onDisconnected: () => {
        state.disconnects += 1;
      },
      onDiagnostic: (message) => state.diagnostics.push(message),
      onError: (error) => state.errors.push(error),
    },
    clock,
  );
  const source = new FakeSource();
  const info = await controller.connect(source);
  assert.equal(info.deviceId, 'fake');
  assert.equal(controller.isConnected, true);

  source.emit({
    type: 'data',
    flags: 0,
    data: { instantaneousCadence: 70 },
  });
  clock.advance(100);
  source.emit({
    type: 'data',
    flags: 0,
    activity: 'riding',
    data: { instantaneousSpeed: 25, heartRate: 120 },
  });

  assert.equal(state.snapshots.length, 2);
  assert.equal(state.snapshots[1].cadence, 70);
  assert.equal(state.snapshots[1].speed, 25);
  assert.equal(state.snapshots[1].heartRate, 120);
});

test('normalizes optional fields and control events', async () => {
  const state = makeHandlers();
  const { controller } = controllerFor({
    onSnapshot: (snapshot) => {
      state.snapshots.push({ heartRate: snapshot.bike.heartRate });
    },
    onActivity: (activity) => state.activities.push(activity),
    onBattery: (level) => state.batteries.push(level),
    onDisconnected: () => {
      state.disconnects += 1;
    },
    onDiagnostic: (message) => state.diagnostics.push(message),
    onError: (error) => state.errors.push(error),
  });
  const source = new FakeSource();
  await controller.connect(source);

  source.emit({ type: 'data', flags: 0, data: { heartRate: 140 } });
  source.emit({
    type: 'data',
    flags: 0,
    clear: ['heartRate'],
    data: { instantaneousCadence: 60 },
  });
  source.emit({ type: 'activity', activity: 'idle' });
  source.emit({ type: 'battery', level: 88 });
  source.emit({
    type: 'diagnostic',
    message: 'Optional service missing',
  });

  assert.equal(state.snapshots[1].heartRate, undefined);
  assert.deepEqual(state.activities, ['idle']);
  assert.deepEqual(state.batteries, [88]);
  assert.deepEqual(state.diagnostics, ['Optional service missing']);
});

test('source disconnection detaches the source and notifies once', async () => {
  const state = makeHandlers();
  const { controller } = controllerFor({
    onSnapshot: () => undefined,
    onActivity: () => undefined,
    onBattery: () => undefined,
    onDisconnected: () => {
      state.disconnects += 1;
    },
    onDiagnostic: () => undefined,
    onError: () => undefined,
  });
  const source = new FakeSource();
  await controller.connect(source);
  source.emit({ type: 'data', flags: 0, data: { instantaneousCadence: 70 } });

  source.emit({ type: 'disconnected' });
  assert.equal(state.disconnects, 1);
  assert.equal(controller.isConnected, false);
  source.emit({ type: 'data', flags: 0, data: { instantaneousCadence: 90 } });
  assert.equal(state.disconnects, 1);
});

test('manual disconnect releases the active source', async () => {
  const state = makeHandlers();
  const { controller } = controllerFor({
    onSnapshot: () => undefined,
    onActivity: () => undefined,
    onBattery: () => undefined,
    onDisconnected: () => {
      state.disconnects += 1;
    },
    onDiagnostic: () => undefined,
    onError: () => undefined,
  });
  const source = new FakeSource();
  await controller.connect(source);
  controller.disconnect();

  assert.equal(source.disconnectCalls, 1);
  assert.equal(controller.isConnected, false);
  assert.equal(state.disconnects, 0);
});
