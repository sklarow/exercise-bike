import noble from '@stoprocent/noble';
import type { Noble, Peripheral } from '@stoprocent/noble';

import { normalizeUuid } from './uuids';
import { delay, withTimeout } from './util';

export type { Noble, Peripheral };

/**
 * The S3 advertises as YESOUL<serial> on at least one unit, and as
 * YS_G1_xxxxxx on others (it is internally the "G1" line).
 */
const YESOUL_NAME_PATTERN = /^(ys[_-]?g1|yesoul)/i;
const YESOUL_NAME_LOOSE = /yesoul/i;
/** Company id used by Yesoul's legacy BMC protocol, seen in advertising data. */
const YESOUL_COMPANY_ID = 637;

export function getNoble(): Noble {
  return noble;
}

export async function ensurePoweredOn(timeoutMs = 15_000): Promise<Noble> {
  if (noble.state !== 'poweredOn') {
    try {
      await noble.waitForPoweredOnAsync(timeoutMs);
    } catch {
      throw new Error(adapterHint(noble.state));
    }
  }
  return noble;
}

function adapterHint(state: string): string {
  switch (state) {
    case 'unauthorized':
      return 'Bluetooth access denied. Open System Settings > Privacy & Security > Bluetooth, enable your terminal app, then rerun.';
    case 'poweredOff':
      return 'Bluetooth is off. Turn it on and rerun.';
    case 'unsupported':
      return 'This machine does not support Bluetooth LE.';
    default:
      return `Bluetooth adapter is not ready (state: ${state}).`;
  }
}

export interface Candidate {
  peripheral: Peripheral;
  score: number;
  reasons: string[];
}

export function manufacturerId(data: Buffer | undefined): number | undefined {
  if (!data || data.length < 2) return undefined;
  return data.readUInt16LE(0);
}

/**
 * Rank how likely a peripheral is to be the bike. Name matches are strongest;
 * a bare FTMS advertisement is only a weak hint because treadmills use it too.
 */
export function scorePeripheral(peripheral: Peripheral): Candidate {
  const advertisement = peripheral.advertisement;
  const name = advertisement.localName ?? '';
  const serviceUuids = (advertisement.serviceUuids ?? []).map(normalizeUuid);
  const reasons: string[] = [];
  let score = 0;

  if (YESOUL_NAME_PATTERN.test(name)) {
    score += 100;
    reasons.push('name matches YESOUL/YS_G1');
  } else if (YESOUL_NAME_LOOSE.test(name)) {
    score += 90;
    reasons.push('name contains "yesoul"');
  }

  if (manufacturerId(advertisement.manufacturerData) === YESOUL_COMPANY_ID) {
    score += 80;
    reasons.push('Yesoul company id 0x027d');
  }
  if (serviceUuids.includes('1826')) {
    score += 40;
    reasons.push('advertises FTMS (0x1826)');
  }
  if (serviceUuids.includes('1818')) {
    score += 10;
    reasons.push('advertises Cycling Power (0x1818)');
  }
  if (serviceUuids.includes('1816')) {
    score += 10;
    reasons.push('advertises CSC (0x1816)');
  }

  return { peripheral, score, reasons };
}

/**
 * Scan for `durationMs`, returning every distinct peripheral seen.
 *
 * Pass `serviceFilter` to let CoreBluetooth do the matching. That is the only
 * reliable way to find FTMS devices on macOS, which reports an empty
 * `advertisement.serviceUuids` for every peripheral.
 */
export async function scan(durationMs: number, serviceFilter: string[] = []): Promise<Peripheral[]> {
  const seen = new Map<string, Peripheral>();
  const onDiscover = (peripheral: Peripheral): void => {
    seen.set(peripheral.id, peripheral);
  };

  noble.on('discover', onDiscover);
  try {
    await noble.startScanningAsync(serviceFilter, true);
    await delay(durationMs);
  } finally {
    await noble.stopScanningAsync().catch(() => undefined);
    noble.removeListener('discover', onDiscover);
  }

  return [...seen.values()];
}

export function pickBike(peripherals: Peripheral[], nameFilter?: string): Peripheral | undefined {
  if (nameFilter) {
    const needle = nameFilter.toLowerCase();
    const match = peripherals.find((peripheral) =>
      (peripheral.advertisement.localName ?? '').toLowerCase().includes(needle),
    );
    if (match) return match;
    throw new Error(`No device whose name contains "${nameFilter}" was found.`);
  }

  const ranked = peripherals.map(scorePeripheral).sort((a, b) => b.score - a.score);
  const best = ranked[0];
  return best && best.score > 0 ? best.peripheral : undefined;
}

export function describePeripheral(peripheral: Peripheral): string {
  const name = peripheral.advertisement.localName || '(no name)';
  return `${name} [${peripheral.id}]`;
}

export async function connect(peripheral: Peripheral, timeoutMs = 20_000): Promise<void> {
  if (peripheral.state === 'connected') return;
  await withTimeout(peripheral.connectAsync(), timeoutMs, `Connecting to ${describePeripheral(peripheral)}`);
}

export async function disconnect(peripheral: Peripheral): Promise<void> {
  if (peripheral.state !== 'connected') return;
  await withTimeout(peripheral.disconnectAsync(), 5_000, 'Disconnecting').catch(() => undefined);
}
