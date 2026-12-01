import assert from 'node:assert/strict';
import test from 'node:test';

import { CLI_CONFIG } from '../config/cli.config';
import { FTMS_PROTOCOL } from '../config/protocol.config';
import type {
  AdvertisedDevice,
  BleConnection,
  BleScanner,
  IndoorBikeDataNotifications,
  IndoorBikeDataSubscription,
} from '../ports/ble';
import type { GattExplorer, GattTree } from '../ports/gatt';
import type { CliDeps, CliRuntime } from './deps';
import { execute } from './execute';

const METRICS_PACKET = new Uint8Array([
  245, 1, 136, 0, 246, 0, 0, 53, 0, 107, 0, 71, 0, 4, 0, 255, 255, 255,
]);
const METRICS_HEX = 'f5018800f6000035006b0047000400ffffff';

function device(
  overrides: Partial<AdvertisedDevice> = {},
): AdvertisedDevice {
  return {
    id: 'dev-1',
    name: 'YESOUL S3',
    rssi: -50,
    serviceUuids: ['1826'],
    ...overrides,
  };
}

function emptyTree(deviceName = 'dev-1'): GattTree {
  return {
    deviceName,
    services: [],
    descriptorDiscoveryUnavailable: false,
  };
}

class FakeRuntime implements CliRuntime {
  readonly outLines: string[] = [];
  readonly errLines: string[] = [];
  interrupt?: () => void;
  nowMs = Date.UTC(2026, 0, 1, 12, 0, 0, 123);
  private resolveInterrupt: () => void = () => undefined;
  readonly interruptReady = new Promise<void>((resolve) => {
    this.resolveInterrupt = resolve;
  });

  out(line = ''): void {
    this.outLines.push(line);
  }

  err(line: string): void {
    this.errLines.push(line);
  }

  now(): number {
    return this.nowMs;
  }

  onInterrupt(listener: () => void): () => void {
    this.interrupt = listener;
    this.resolveInterrupt();
    return () => {
      if (this.interrupt === listener) this.interrupt = undefined;
    };
  }
}

class FakeScanner implements BleScanner {
  readonly scans: Array<{
    durationMs: number;
    serviceFilter?: string[];
  }> = [];
  readyCalls = 0;

  constructor(private readonly results: AdvertisedDevice[][]) {}

  async ensureReady(): Promise<void> {
    this.readyCalls += 1;
  }

  async scan(
    durationMs: number,
    serviceFilter?: string[],
  ): Promise<AdvertisedDevice[]> {
    this.scans.push({ durationMs, serviceFilter });
    return this.results.shift() ?? [];
  }
}

class FakeConnection implements BleConnection {
  readonly connected: string[] = [];
  readonly disconnected: string[] = [];

  async connect(target: AdvertisedDevice): Promise<void> {
    this.connected.push(target.id);
  }

  async disconnect(target: AdvertisedDevice): Promise<void> {
    this.disconnected.push(target.id);
  }
}

class FakeGatt implements GattExplorer {
  constructor(
    private readonly tree: GattTree = emptyTree(),
    private readonly failure?: Error,
  ) {}

  async discover(_device: AdvertisedDevice): Promise<GattTree> {
    if (this.failure) throw this.failure;
    return this.tree;
  }
}

class FakeNotifications implements IndoorBikeDataNotifications {
  handler?: (packet: Uint8Array) => void;
  disconnect?: () => void;
  unsubscribes = 0;
  private resolveSubscribed: () => void = () => undefined;
  readonly subscribed = new Promise<void>((resolve) => {
    this.resolveSubscribed = resolve;
  });

  async subscribe(
    _device: AdvertisedDevice,
    onPacket: (packet: Uint8Array) => void,
  ): Promise<IndoorBikeDataSubscription> {
    this.handler = onPacket;
    this.resolveSubscribed();
    return {
      unsubscribe: async () => {
        this.unsubscribes += 1;
      },
      onDisconnect: (listener) => {
        this.disconnect = listener;
        return () => {
          if (this.disconnect === listener) this.disconnect = undefined;
        };
      },
    };
  }

  emit(packet: Uint8Array): void {
    this.handler?.(packet);
  }

  dropConnection(): void {
    this.disconnect?.();
  }
}

function makeDeps(
  options: {
    scans?: AdvertisedDevice[][];
    tree?: GattTree;
    gattError?: Error;
  } = {},
): {
  deps: CliDeps;
  runtime: FakeRuntime;
  scanner: FakeScanner;
  connection: FakeConnection;
  notifications: FakeNotifications;
} {
  const runtime = new FakeRuntime();
  const scanner = new FakeScanner(options.scans ?? []);
  const connection = new FakeConnection();
  const notifications = new FakeNotifications();
  return {
    deps: {
      scanner,
      connection,
      gatt: new FakeGatt(options.tree, options.gattError),
      notifications,
      runtime,
    },
    runtime,
    scanner,
    connection,
    notifications,
  };
}

test('help prints usage without touching Bluetooth', async () => {
  const env = makeDeps();
  await execute(['help'], env.deps);
  assert.match(env.runtime.outLines.join('\n'), /Usage:/);
  assert.equal(env.scanner.readyCalls, 0);
});

test('unknown commands prepare Bluetooth, print help, then fail', async () => {
  const env = makeDeps();
  await assert.rejects(
    execute(['bogus'], env.deps),
    /Unknown command: bogus/,
  );
  assert.equal(env.scanner.readyCalls, 1);
  assert.match(env.runtime.outLines.join('\n'), /Usage:/);
});

test('invalid options fail before Bluetooth is touched', async () => {
  const env = makeDeps();
  await assert.rejects(
    execute(['scan', '--timeout', '0'], env.deps),
    /--timeout needs a positive number of seconds/,
  );
  assert.equal(env.scanner.readyCalls, 0);
});

test('scan lists candidates, picks the bike, and notes missing services', async () => {
  const env = makeDeps({
    scans: [
      [
        device({ serviceUuids: [] }),
        device({
          id: 'other',
          name: 'Treadmill',
          serviceUuids: [],
        }),
      ],
    ],
  });

  await execute(['scan'], env.deps);

  assert.equal(env.scanner.readyCalls, 1);
  assert.deepEqual(env.scanner.scans, [
    { durationMs: CLI_CONFIG.defaultScanMs, serviceFilter: undefined },
  ]);
  assert.equal(env.runtime.outLines[0], 'Scanning for 10s...');

  const output = env.runtime.outLines.join('\n');
  assert.match(
    output,
    /\* YESOUL S3\s+rssi\s+-50 {2}services: -/,
  );
  assert.match(output, /Bike candidate: YESOUL S3 \[dev-1\]/);
  assert.match(
    output,
    /Note: macOS does not expose advertised service UUIDs/,
  );
});

test('scan reports an empty scan', async () => {
  const env = makeDeps({ scans: [[]] });
  await execute(['scan'], env.deps);
  assert.deepEqual(env.runtime.outLines, [
    'Scanning for 10s...',
    'No BLE devices found. Pedal once to wake the bike and make sure the YESOUL app is disconnected.',
  ]);
});

test('dump connects, presents the tree, and disconnects', async () => {
  const env = makeDeps({
    scans: [[device()]],
    tree: emptyTree('YESOUL S3'),
  });

  await execute(['dump'], env.deps);

  assert.deepEqual(env.connection.connected, ['dev-1']);
  assert.deepEqual(env.connection.disconnected, ['dev-1']);
  assert.ok(env.runtime.outLines.includes('Connecting...'));
  assert.ok(env.runtime.outLines.includes('Summary'));
});

test('dump disconnects when discovery fails', async () => {
  const env = makeDeps({
    scans: [[device()]],
    gattError: new Error('read failed'),
  });

  await assert.rejects(execute(['dump'], env.deps), /read failed/);
  assert.deepEqual(env.connection.connected, ['dev-1']);
  assert.deepEqual(env.connection.disconnected, ['dev-1']);
});

test('find falls back to an FTMS-filtered scan when no name matches', async () => {
  const ftmsOnly = device({
    id: 'ftms-1',
    name: 'Unknown Bike',
    serviceUuids: [],
  });
  const env = makeDeps({ scans: [[], [ftmsOnly]] });

  await execute(['dump'], env.deps);

  assert.deepEqual(env.scanner.scans, [
    { durationMs: CLI_CONFIG.defaultScanMs, serviceFilter: undefined },
    {
      durationMs: CLI_CONFIG.ftmsFallbackScanMs,
      serviceFilter: [FTMS_PROTOCOL.serviceUuid16],
    },
  ]);
  const output = env.runtime.outLines.join('\n');
  assert.match(
    output,
    /No name match\. Retrying with an FTMS \(0x1826\) service filter\.\.\./,
  );
  assert.match(
    output,
    /Found Unknown Bike \[ftms-1\] \(only device advertising FTMS\)/,
  );
});

test('find rejects multiple FTMS devices without connecting', async () => {
  const env = makeDeps({
    scans: [
      [],
      [device({ id: 'a' }), device({ id: 'b' })],
    ],
  });

  await assert.rejects(
    execute(['dump'], env.deps),
    /Multiple FTMS devices found/,
  );
  assert.deepEqual(env.connection.connected, []);
});

test('find rejects a name filter that matches nothing', async () => {
  const env = makeDeps({ scans: [[device()]] });
  await assert.rejects(
    execute(['dump', '--name', 'nope'], env.deps),
    /No device whose name contains "nope" was found\./,
  );
  assert.equal(env.scanner.scans.length, 1);
});

test('find reports empty scans and unknown devices', async () => {
  const empty = makeDeps({ scans: [[], []] });
  await assert.rejects(
    execute(['dump'], empty.deps),
    /No BLE devices found\. Pedal once/,
  );

  const unknown = makeDeps({
    scans: [
      [device({ name: 'Treadmill', serviceUuids: [] })],
      [],
    ],
  });
  await assert.rejects(
    execute(['dump'], unknown.deps),
    /No Yesoul bike found\./,
  );
});

test('live streams packets and stops on interrupt', async () => {
  const env = makeDeps({ scans: [[device()]] });
  const run = execute(['live'], env.deps);
  await env.notifications.subscribed;
  await env.runtime.interruptReady;

  env.notifications.emit(METRICS_PACKET);
  env.notifications.emit(new Uint8Array([0]));
  env.runtime.interrupt?.();
  await run;

  const output = env.runtime.outLines.join('\n');
  assert.match(output, /Subscribed to Indoor Bike Data \(0x2AD2\)\./);
  assert.match(output, /\[\d{2}:\d{2}:\d{2}\.\d\] {2}.*68 rpm/);
  assert.match(
    output,
    /Stopped after 2 notification\(s\), 1 decode failure\(s\)\./,
  );
  assert.match(output, /Final: /);
  assert.equal(env.runtime.errLines.length, 1);
  assert.match(env.runtime.errLines[0], /decode failed:.*raw 00/);
  assert.equal(env.notifications.unsubscribes, 1);
  assert.deepEqual(env.connection.disconnected, ['dev-1']);
});

test('live emits JSON when asked', async () => {
  const env = makeDeps({ scans: [[device()]] });
  const run = execute(['live', '--json'], env.deps);
  await env.notifications.subscribed;
  await env.runtime.interruptReady;

  env.notifications.emit(METRICS_PACKET);
  env.runtime.interrupt?.();
  await run;

  const line = env.runtime.outLines.find((entry) => entry.startsWith('{'));
  assert.ok(line);
  const parsed = JSON.parse(line) as Record<string, unknown>;
  assert.equal(parsed.flags, '0x01f5');
  assert.equal(parsed.instantaneousCadence, 68);
  assert.equal(parsed.totalDistance, 246);
  assert.equal(parsed.raw, METRICS_HEX);
});

test('live appends raw hex when asked', async () => {
  const env = makeDeps({ scans: [[device()]] });
  const run = execute(['live', '--raw'], env.deps);
  await env.notifications.subscribed;
  await env.runtime.interruptReady;

  env.notifications.emit(METRICS_PACKET);
  env.runtime.interrupt?.();
  await run;

  const line = env.runtime.outLines.find((entry) =>
    entry.includes('68 rpm'),
  );
  assert.ok(line?.endsWith(`[${METRICS_HEX}]`));
});

test('live stops when the bike disconnects', async () => {
  const env = makeDeps({ scans: [[device()]] });
  const run = execute(['live'], env.deps);
  await env.notifications.subscribed;
  await env.runtime.interruptReady;

  env.notifications.dropConnection();
  await run;

  const output = env.runtime.outLines.join('\n');
  assert.match(
    output,
    /Stopped \(bike disconnected\) after 0 notification\(s\)\./,
  );
  assert.ok(!output.includes('Final: '));
  assert.equal(env.notifications.unsubscribes, 1);
  assert.deepEqual(env.connection.disconnected, ['dev-1']);
});
