import type { Characteristic, Descriptor, Peripheral, Service } from '@stoprocent/noble';

import { CLI_CONFIG } from './config/cli.config';
import { FTMS_PROTOCOL } from './config/protocol.config';
import { decodeTrainingStatus } from './domain/telemetry/decoder';
import { characteristicName, descriptorName, normalizeUuid, serviceName } from './uuids';
import { errorMessage, hex, withTimeout } from './util';

const READ_TIMEOUT_MS = CLI_CONFIG.gattReadTimeoutMs;

const MACHINE_FEATURES = [
  'Average Speed',
  'Cadence',
  'Total Distance',
  'Inclination',
  'Elevation Gain',
  'Pace',
  'Step Count',
  'Resistance Level',
  'Stride Count',
  'Expended Energy',
  'Heart Rate',
  'Metabolic Equivalent',
  'Elapsed Time',
  'Remaining Time',
  'Power Measurement',
  'Force on Belt and Power Output',
  'User Data Retention',
];

const TARGET_FEATURES = [
  'Target Speed',
  'Target Inclination',
  'Target Resistance',
  'Target Power',
  'Target Heart Rate',
  'Targeted Expended Energy',
  'Targeted Step Number',
  'Targeted Stride Number',
  'Targeted Distance',
  'Targeted Training Time',
  'Indoor Bike Simulation Parameters',
  'Wheel Circumference',
  'Spin Down Control',
  'Cadence Support',
  'Two Users',
];

function setBits(word: number, names: string[]): string[] {
  const set: string[] = [];
  for (let index = 0; index < names.length; index += 1) {
    if ((word & (1 << index)) !== 0) set.push(names[index]);
  }
  return set;
}

function describeFtmsFeature(value: Buffer): string {
  if (value.length < 4) return hex(value);
  const machine = value.readUInt32LE(0);
  const machineBits = setBits(machine, MACHINE_FEATURES).join(', ') || 'none';
  const parts = [`machine=0x${machine.toString(16).padStart(8, '0')} (${machineBits})`];
  if (value.length >= 8) {
    const target = value.readUInt32LE(4);
    const targetBits = setBits(target, TARGET_FEATURES).join(', ') || 'none';
    parts.push(`target=0x${target.toString(16).padStart(8, '0')} (${targetBits})`);
  }
  return parts.join('; ');
}

function describeSpeedRange(value: Buffer): string {
  if (value.length < 6) return hex(value);
  return `${(value.readUInt16LE(0) / 100).toFixed(2)} - ${(value.readUInt16LE(2) / 100).toFixed(2)} km/h, increment ${(value.readUInt16LE(4) / 100).toFixed(2)}`;
}

function describeInclinationRange(value: Buffer): string {
  if (value.length < 6) return hex(value);
  return `${(value.readInt16LE(0) / 10).toFixed(1)} - ${(value.readInt16LE(2) / 10).toFixed(1)} %, increment ${(value.readUInt16LE(4) / 10).toFixed(1)}`;
}

function describeResistanceRange(value: Buffer): string {
  if (value.length < 6) return hex(value);
  // 0x2AD6 declares DecimalExponent -1 on all three fields.
  return `${(value.readInt16LE(0) / 10).toFixed(1)} - ${(value.readInt16LE(2) / 10).toFixed(1)}, increment ${(value.readUInt16LE(4) / 10).toFixed(1)}`;
}

function describeHeartRateRange(value: Buffer): string {
  if (value.length < 3) return hex(value);
  return `${value[0]} - ${value[1]} bpm, increment ${value[2]}`;
}

function describePowerRange(value: Buffer): string {
  if (value.length < 6) return hex(value);
  return `${value.readInt16LE(0)} - ${value.readInt16LE(2)} W, increment ${value.readUInt16LE(4)}`;
}

const STRING_CHARACTERISTICS = new Set(['2a00', '2a24', '2a25', '2a26', '2a27', '2a28', '2a29']);

export function describeValue(uuid: string, value: Buffer): string {
  switch (uuid) {
    case '2a19':
      return value.length >= 1 ? `${value[0]} %` : hex(value);
    case '2acc':
      return describeFtmsFeature(value);
    case '2ad3':
      try {
        const status = decodeTrainingStatus(value);
        const code = `0x${status.code.toString(16).padStart(2, '0')}`;
        return `${status.label} (${code})${status.stringPending ? ' (string follows)' : ''}`;
      } catch {
        return hex(value);
      }
    case '2ad4':
      return describeSpeedRange(value);
    case '2ad5':
      return describeInclinationRange(value);
    case '2ad6':
      return describeResistanceRange(value);
    case '2ad7':
      return describeHeartRateRange(value);
    case '2ad8':
      return describePowerRange(value);
    default:
      if (STRING_CHARACTERISTICS.has(uuid)) {
        return JSON.stringify(value.toString('utf8').replace(/\0/g, '').trim());
      }
      return hex(value);
  }
}

interface DescriptorState {
  unavailable: boolean;
}

/**
 * Descriptors are not populated by discoverAllServicesAndCharacteristics on
 * macOS, and some stacks do not support descriptor discovery at all. Try once,
 * then stop asking and fall back to whatever is already attached.
 */
async function discoverDescriptors(
  characteristic: Characteristic,
  state: DescriptorState,
): Promise<Descriptor[]> {
  const existing = characteristic.descriptors;
  if (Array.isArray(existing) && existing.length > 0) return existing;
  if (state.unavailable) return [];

  try {
    const discovered = await withTimeout(
      characteristic.discoverDescriptorsAsync(),
      READ_TIMEOUT_MS,
      'discover descriptors',
    );
    return Array.isArray(discovered) ? discovered : [];
  } catch {
    state.unavailable = true;
    console.log('    (descriptor discovery is not available on this platform)');
    return [];
  }
}

async function readCharacteristic(characteristic: Characteristic, uuid: string): Promise<Buffer | undefined> {
  if (!(characteristic.properties ?? []).includes('read')) return undefined;
  try {
    return await withTimeout(characteristic.readAsync(), READ_TIMEOUT_MS, `read 0x${uuid}`);
  } catch (error) {
    console.log(`    value: <${errorMessage(error)}>`);
    return undefined;
  }
}

export async function dumpGatt(peripheral: Peripheral): Promise<void> {
  const { services } = await peripheral.discoverAllServicesAndCharacteristicsAsync();
  const values = new Map<string, Buffer>();
  const descriptorState: DescriptorState = { unavailable: false };
  const name = peripheral.advertisement.localName || peripheral.id;

  console.log(`\nDiscovered ${services.length} service(s) on ${name}\n`);

  for (const service of services) {
    const serviceUuid = normalizeUuid(service.uuid);
    console.log(`Service 0x${serviceUuid}  ${serviceName(serviceUuid)}`);
    for (const characteristic of service.characteristics ?? []) {
      const characteristicUuid = normalizeUuid(characteristic.uuid);
      const properties = (characteristic.properties ?? []).join(', ') || 'none';
      console.log(
        `  Characteristic 0x${characteristicUuid}  ${characteristicName(characteristicUuid)}  [${properties}]`,
      );
      for (const descriptor of await discoverDescriptors(characteristic, descriptorState)) {
        const descriptorUuid = normalizeUuid(descriptor.uuid);
        console.log(`    Descriptor 0x${descriptorUuid}  ${descriptorName(descriptorUuid)}`);
      }
      const value = await readCharacteristic(characteristic, characteristicUuid);
      if (value) {
        values.set(characteristicUuid, value);
        console.log(`    value: ${describeValue(characteristicUuid, value)}`);
      }
    }
    console.log('');
  }

  printSummary(services, values);
}

function printSummary(services: Service[], values: Map<string, Buffer>): void {
  const serviceUuids = new Set(services.map((service) => normalizeUuid(service.uuid)));
  console.log('Summary');
  console.log(
    `  FTMS service (0x${FTMS_PROTOCOL.serviceUuid16}):      ${
      serviceUuids.has(FTMS_PROTOCOL.serviceUuid16) ? 'yes' : 'no'
    }`,
  );
  console.log(`  Yesoul legacy (0xFFF0):     ${serviceUuids.has('fff0') ? 'yes' : 'no'}`);

  const manufacturer = values.get('2a29');
  if (manufacturer) {
    console.log(`  Manufacturer:               ${manufacturer.toString('utf8').replace(/\0/g, '').trim()}`);
  }
  const model = values.get('2a24');
  if (model) {
    console.log(`  Model:                      ${model.toString('utf8').replace(/\0/g, '').trim()}`);
  }
  const feature = values.get('2acc');
  if (feature) {
    console.log(`  FTMS features:              ${describeFtmsFeature(feature)}`);
  }

  const ranges: Array<[string, string]> = [
    ['2ad4', 'Supported speed range'],
    ['2ad5', 'Supported inclination range'],
    ['2ad6', 'Supported resistance range'],
    ['2ad7', 'Supported heart rate range'],
    ['2ad8', 'Supported power range'],
  ];
  for (const [uuid, label] of ranges) {
    const value = values.get(uuid);
    if (value) console.log(`  ${label.padEnd(28)}${describeValue(uuid, value)}`);
  }

  if (serviceUuids.has(FTMS_PROTOCOL.serviceUuid16) && !values.has('2acc')) {
    console.log('  (FTMS Feature characteristic is present but was not readable)');
  }
}
