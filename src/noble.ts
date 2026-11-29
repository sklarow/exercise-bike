import noble from '@stoprocent/noble';
import type { Noble, Peripheral } from '@stoprocent/noble';

import { CLI_CONFIG } from './config/cli.config';
import { DEVICE_CONFIG } from './config/device.config';
import { FTMS_PROTOCOL } from './config/protocol.config';
import { normalizeUuid } from './uuids';
import { delay, withTimeout } from './util';

export type { Noble, Peripheral };

export function getNoble(): Noble {
  return noble;
}

export async function ensurePoweredOn(
  timeoutMs = CLI_CONFIG.adapterPowerOnTimeoutMs,
): Promise<Noble> {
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

  const ranking = DEVICE_CONFIG.ranking;
  if (DEVICE_CONFIG.strictNamePattern.test(name)) {
    score += ranking.strictName;
    reasons.push('name matches YESOUL/YS_G1');
  } else if (DEVICE_CONFIG.looseNamePattern.test(name)) {
    score += ranking.looseName;
    reasons.push('name contains "yesoul"');
  }

  if (manufacturerId(advertisement.manufacturerData) === DEVICE_CONFIG.companyId) {
    score += ranking.company;
    reasons.push('Yesoul company id 0x027d');
  }
  if (serviceUuids.includes(FTMS_PROTOCOL.serviceUuid16)) {
    score += ranking.ftms;
    reasons.push('advertises FTMS (0x1826)');
  }
  if (serviceUuids.includes(FTMS_PROTOCOL.cyclingPowerServiceUuid16)) {
    score += ranking.cyclingPower;
    reasons.push('advertises Cycling Power (0x1818)');
  }
  if (serviceUuids.includes(FTMS_PROTOCOL.cscServiceUuid16)) {
    score += ranking.csc;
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
  return best && best.score >= DEVICE_CONFIG.ranking.minScore
    ? best.peripheral
    : undefined;
}

export function describePeripheral(peripheral: Peripheral): string {
  const name = peripheral.advertisement.localName || '(no name)';
  return `${name} [${peripheral.id}]`;
}

export async function connect(
  peripheral: Peripheral,
  timeoutMs = CLI_CONFIG.connectTimeoutMs,
): Promise<void> {
  if (peripheral.state === 'connected') return;
  await withTimeout(peripheral.connectAsync(), timeoutMs, `Connecting to ${describePeripheral(peripheral)}`);
}

export async function disconnect(peripheral: Peripheral): Promise<void> {
  if (peripheral.state !== 'connected') return;
  await withTimeout(
    peripheral.disconnectAsync(),
    CLI_CONFIG.disconnectTimeoutMs,
    'Disconnecting',
  ).catch(() => undefined);
}
