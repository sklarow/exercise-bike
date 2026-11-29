import type { Peripheral } from '@stoprocent/noble';

import { CLI_CONFIG } from './config/cli.config';
import { DEVICE_CONFIG } from './config/device.config';
import { FTMS_PROTOCOL } from './config/protocol.config';
import { decodeIndoorBikeData } from './domain/telemetry/decoder';
import { mergeBikeState } from './domain/telemetry/merge';
import type { BikeState } from './domain/telemetry/types';
import { formatBikeState } from './format/bike-state';
import { dumpGatt } from './gatt';
import {
  connect,
  describePeripheral,
  disconnect,
  ensurePoweredOn,
  manufacturerId,
  pickBike,
  scan,
  scorePeripheral,
  type Candidate,
} from './noble';
import { normalizeUuid } from './uuids';
import { errorMessage } from './util';

interface Options {
  name?: string;
  timeoutMs: number;
  json: boolean;
  raw: boolean;
}

function parseOptions(args: string[]): Options {
  const options: Options = {
    timeoutMs: CLI_CONFIG.defaultScanMs,
    json: false,
    raw: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    switch (arg) {
      case '--name': {
        const value = args[index + 1];
        if (!value) throw new Error('--name needs a value');
        options.name = value;
        index += 1;
        break;
      }
      case '--timeout': {
        const seconds = Number(args[index + 1]);
        if (!Number.isFinite(seconds) || seconds <= 0) {
          throw new Error('--timeout needs a positive number of seconds');
        }
        options.timeoutMs = seconds * 1000;
        index += 1;
        break;
      }
      case '--json':
        options.json = true;
        break;
      case '--raw':
        options.raw = true;
        break;
      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }

  return options;
}

function printHelp(): void {
  console.log(`Yesoul S3 BLE telemetry PoC

Usage:
  npm run scan  [--timeout <seconds>]
  npm run dump  [--name <substring>] [--timeout <seconds>]
  npm run live  [--name <substring>] [--timeout <seconds>] [--json] [--raw]

Commands:
  scan   List nearby BLE devices and flag the bike
  dump   Connect and print the full GATT tree plus decoded device info
  live   Stream decoded Indoor Bike Data (0x2AD2) to the terminal

Options:
  --name <substring>   Pick a device whose advertised name contains this
  --timeout <seconds>  Scan duration (default ${CLI_CONFIG.defaultScanMs / 1000})
  --json               Emit one JSON object per notification
  --raw                Append raw packet hex to each line (live only)

Notes:
  - Pedal once to wake the bike; it may stop advertising when idle
  - Force-quit the YESOUL phone app first: the bike accepts one connection
  - The first run triggers a macOS Bluetooth permission prompt`);
}

async function findBike(options: Options): Promise<Peripheral> {
  console.log(`Scanning for ${options.timeoutMs / 1000}s...`);
  const seen = await scan(options.timeoutMs);
  const named = pickBike(seen, options.name);
  if (named) {
    console.log(`Found ${describePeripheral(named)}`);
    return named;
  }

  // macOS never reports advertised service UUIDs, so "advertises FTMS" can't be
  // scored from the first scan. Let CoreBluetooth filter on the service instead.
  if (!options.name) {
    console.log('No name match. Retrying with an FTMS (0x1826) service filter...');
    const ftmsDevices = await scan(CLI_CONFIG.ftmsFallbackScanMs, [
      FTMS_PROTOCOL.serviceUuid16,
    ]);
    if (ftmsDevices.length === 1) {
      console.log(`Found ${describePeripheral(ftmsDevices[0])} (only device advertising FTMS)`);
      return ftmsDevices[0];
    }
    if (ftmsDevices.length > 1) {
      const list = ftmsDevices.map(describePeripheral).join('\n  ');
      throw new Error(`Multiple FTMS devices found:\n  ${list}\nRerun with --name <substring> to choose one.`);
    }
  }

  if (seen.length === 0) {
    throw new Error(
      'No BLE devices found. Pedal once to wake the bike and make sure the YESOUL app is disconnected.',
    );
  }
  throw new Error(
    'No Yesoul bike found. Pedal once to wake it, disconnect the YESOUL app, or pass --name <substring>.',
  );
}

function printCandidate({ peripheral, score, reasons }: Candidate): void {
  const advertisement = peripheral.advertisement;
  const name = (advertisement.localName || '(no name)').padEnd(26);
  const services = (advertisement.serviceUuids ?? []).map(normalizeUuid).join(', ') || '-';
  const company = manufacturerId(advertisement.manufacturerData);
  const flag = score >= DEVICE_CONFIG.ranking.starScore ? '*' : ' ';
  console.log(`${flag} ${name} rssi ${String(peripheral.rssi).padStart(4)}  services: ${services}`);
  console.log(
    `    id: ${peripheral.id}${company !== undefined ? `  company: 0x${company.toString(16).padStart(4, '0')}` : ''}`,
  );
  if (reasons.length > 0) console.log(`    matches: ${reasons.join('; ')}`);
}

async function runScan(options: Options): Promise<void> {
  console.log(`Scanning for ${options.timeoutMs / 1000}s...`);
  const peripherals = await scan(options.timeoutMs);

  if (peripherals.length === 0) {
    console.log('No BLE devices found. Pedal once to wake the bike and make sure the YESOUL app is disconnected.');
    return;
  }

  const candidates = peripherals
    .map(scorePeripheral)
    .sort((a, b) => b.score - a.score || a.peripheral.id.localeCompare(b.peripheral.id));

  console.log('');
  for (const candidate of candidates) printCandidate(candidate);

  const bike = pickBike(peripherals);
  console.log('');
  if (bike) {
    console.log(`Bike candidate: ${describePeripheral(bike)}`);
  } else {
    console.log('No Yesoul-looking device found. Try --name <substring> if it advertises under another name.');
  }

  const anyServices = peripherals.some((peripheral) => (peripheral.advertisement.serviceUuids ?? []).length > 0);
  if (!anyServices) {
    console.log('Note: macOS does not expose advertised service UUIDs, so the services column stays empty here.');
  }
}

async function runDump(options: Options): Promise<void> {
  const peripheral = await findBike(options);
  console.log('Connecting...');
  await connect(peripheral);
  try {
    await dumpGatt(peripheral);
  } finally {
    await disconnect(peripheral);
  }
}

async function runLive(options: Options): Promise<void> {
  const peripheral = await findBike(options);
  console.log('Connecting...');
  await connect(peripheral);
  try {
    await stream(peripheral, options);
  } finally {
    await disconnect(peripheral);
  }
}

async function stream(peripheral: Peripheral, options: Options): Promise<void> {
  const { services } = await peripheral.discoverAllServicesAndCharacteristicsAsync();

  const ftms = services.find(
    (service) => normalizeUuid(service.uuid) === FTMS_PROTOCOL.serviceUuid16,
  );
  if (!ftms) {
    throw new Error('FTMS service (0x1826) not found. Run `npm run dump` to inspect what this bike exposes.');
  }

  const indoorBikeData = ftms.characteristics.find(
    (characteristic) =>
      normalizeUuid(characteristic.uuid) ===
      FTMS_PROTOCOL.indoorBikeDataUuid16,
  );
  if (!indoorBikeData) {
    throw new Error('Indoor Bike Data (0x2AD2) not found. Run `npm run dump` to inspect the FTMS service.');
  }

  let state: BikeState | undefined;
  let notifications = 0;
  let failures = 0;

  const onData = (buffer: Buffer, isNotification: boolean): void => {
    if (!isNotification) return;
    notifications += 1;

    try {
      const { flags, data } = decodeIndoorBikeData(buffer);
      state = mergeBikeState(state, data);

      if (options.json) {
        console.log(
          JSON.stringify({
            time: new Date().toISOString(),
            flags: `0x${flags.toString(16).padStart(4, '0')}`,
            ...state,
            raw: buffer.toString('hex'),
          }),
        );
      } else {
        const suffix = options.raw ? `   [${buffer.toString('hex')}]` : '';
        console.log(`[${timestamp()}]  ${formatBikeState(state)}${suffix}`);
      }
    } catch (error) {
      failures += 1;
      console.error(`[${timestamp()}]  decode failed: ${errorMessage(error)} (raw ${buffer.toString('hex')})`);
    }
  };

  indoorBikeData.on('data', onData);
  try {
    await indoorBikeData.subscribeAsync();
  } catch (error) {
    indoorBikeData.removeListener('data', onData);
    throw new Error(`Could not subscribe to Indoor Bike Data (0x2AD2): ${errorMessage(error)}`);
  }

  console.log('Subscribed to Indoor Bike Data (0x2AD2).');
  console.log('Start pedaling - the bike may only send notifications once it is moving.');
  console.log('Press Ctrl-C to stop.\n');

  const stopReason = await new Promise<'sigint' | 'disconnect'>((resolve) => {
    const finish = (reason: 'sigint' | 'disconnect'): void => {
      process.removeListener('SIGINT', onSigint);
      peripheral.removeListener('disconnect', onDisconnect);
      resolve(reason);
    };
    const onSigint = (): void => finish('sigint');
    const onDisconnect = (): void => finish('disconnect');
    process.once('SIGINT', onSigint);
    peripheral.once('disconnect', onDisconnect);
  });

  indoorBikeData.removeListener('data', onData);
  await indoorBikeData.unsubscribeAsync().catch(() => undefined);

  const failureNote = failures > 0 ? `, ${failures} decode failure(s)` : '';
  const reasonNote = stopReason === 'disconnect' ? ' (bike disconnected)' : '';
  console.log(`\nStopped${reasonNote} after ${notifications} notification(s)${failureNote}.`);
  if (state) console.log(`Final: ${formatBikeState(state)}`);
}

function timestamp(): string {
  const now = new Date();
  return `${now.toTimeString().slice(0, 8)}.${Math.floor(now.getMilliseconds() / 100)}`;
}

async function main(): Promise<void> {
  const [command = 'help', ...args] = process.argv.slice(2);

  if (command === 'help' || command === '--help' || command === '-h') {
    printHelp();
    return;
  }

  const options = parseOptions(args);
  await ensurePoweredOn();

  switch (command) {
    case 'scan':
      await runScan(options);
      break;
    case 'dump':
      await runDump(options);
      break;
    case 'live':
      await runLive(options);
      break;
    default:
      printHelp();
      throw new Error(`Unknown command: ${command}`);
  }
}

function flushAndExit(code: number): void {
  process.exitCode = code;
  process.stdout.write('', () => process.exit(code));
}

main()
  .then(() => flushAndExit(0))
  .catch((error: unknown) => {
    console.error(`\nError: ${errorMessage(error)}`);
    flushAndExit(1);
  });
