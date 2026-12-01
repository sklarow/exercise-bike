import { FTMS_PROTOCOL } from '../../config/protocol.config';
import { decodeHeartRateMeasurement } from '../../domain/heart-rate/decoder';
import { bodySensorLocationName } from '../../domain/heart-rate/sensor-location';
import { decodeTrainingStatus } from '../../domain/telemetry/decoder';
import { decodeUtf8, toHex } from '../../format/bytes';
import type { GattTree } from '../../ports/gatt';
import {
  characteristicName,
  descriptorName,
  serviceName,
} from './gatt-names';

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

const STRING_CHARACTERISTICS = new Set([
  '2a00',
  '2a24',
  '2a25',
  '2a26',
  '2a27',
  '2a28',
  '2a29',
]);

function dataView(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function setBits(word: number, names: string[]): string[] {
  const set: string[] = [];
  for (let index = 0; index < names.length; index += 1) {
    if ((word & (1 << index)) !== 0) set.push(names[index]);
  }
  return set;
}

function describeFtmsFeature(bytes: Uint8Array): string {
  if (bytes.length < 4) return toHex(bytes);
  const view = dataView(bytes);
  const machine = view.getUint32(0, true);
  const machineBits = setBits(machine, MACHINE_FEATURES).join(', ') || 'none';
  const parts = [
    `machine=0x${machine.toString(16).padStart(8, '0')} (${machineBits})`,
  ];
  if (bytes.length >= 8) {
    const target = view.getUint32(4, true);
    const targetBits = setBits(target, TARGET_FEATURES).join(', ') || 'none';
    parts.push(
      `target=0x${target.toString(16).padStart(8, '0')} (${targetBits})`,
    );
  }
  return parts.join('; ');
}

function describeSpeedRange(bytes: Uint8Array): string {
  if (bytes.length < 6) return toHex(bytes);
  const view = dataView(bytes);
  return `${(view.getUint16(0, true) / 100).toFixed(2)} - ${(
    view.getUint16(2, true) / 100
  ).toFixed(2)} km/h, increment ${(
    view.getUint16(4, true) / 100
  ).toFixed(2)}`;
}

function describeInclinationRange(bytes: Uint8Array): string {
  if (bytes.length < 6) return toHex(bytes);
  const view = dataView(bytes);
  return `${(view.getInt16(0, true) / 10).toFixed(1)} - ${(
    view.getInt16(2, true) / 10
  ).toFixed(1)} %, increment ${(view.getUint16(4, true) / 10).toFixed(1)}`;
}

function describeResistanceRange(bytes: Uint8Array): string {
  if (bytes.length < 6) return toHex(bytes);
  // 0x2AD6 declares DecimalExponent -1 on all three fields.
  const view = dataView(bytes);
  return `${(view.getInt16(0, true) / 10).toFixed(1)} - ${(
    view.getInt16(2, true) / 10
  ).toFixed(1)}, increment ${(view.getUint16(4, true) / 10).toFixed(1)}`;
}

function describeHeartRateRange(bytes: Uint8Array): string {
  if (bytes.length < 3) return toHex(bytes);
  return `${bytes[0]} - ${bytes[1]} bpm, increment ${bytes[2]}`;
}

function describePowerRange(bytes: Uint8Array): string {
  if (bytes.length < 6) return toHex(bytes);
  const view = dataView(bytes);
  return `${view.getInt16(0, true)} - ${view.getInt16(
    2,
    true,
  )} W, increment ${view.getUint16(4, true)}`;
}

function describeTrainingStatus(bytes: Uint8Array): string {
  try {
    const status = decodeTrainingStatus(bytes);
    const code = `0x${status.code.toString(16).padStart(2, '0')}`;
    return `${status.label} (${code})${status.stringPending ? ' (string follows)' : ''}`;
  } catch {
    return toHex(bytes);
  }
}

function describeHeartRateMeasurement(bytes: Uint8Array): string {
  try {
    const sample = decodeHeartRateMeasurement(bytes);
    const contact =
      sample.contact === 'contact'
        ? 'contact'
        : sample.contact === 'no-contact'
          ? 'no contact'
          : 'contact n/a';
    const rr =
      sample.rrIntervalsMs.length > 0
        ? `, RR ${sample.rrIntervalsMs
            .map((value) => value.toFixed(1))
            .join(', ')} ms`
        : '';
    const energy =
      sample.energyExpendedKj !== undefined
        ? `, energy ${sample.energyExpendedKj} kJ`
        : '';
    return `${sample.bpm} bpm (${contact}${rr}${energy})`;
  } catch {
    return toHex(bytes);
  }
}

function describeBodySensorLocation(bytes: Uint8Array): string {
  return bytes.length > 0
    ? bodySensorLocationName(bytes[0])
    : toHex(bytes);
}

/** UUID-keyed value decoders used by the GATT dump and its summary. */
const VALUE_DECODERS: Record<string, (bytes: Uint8Array) => string> = {
  '2a19': (bytes) => (bytes.length >= 1 ? `${bytes[0]} %` : toHex(bytes)),
  '2a37': describeHeartRateMeasurement,
  '2a38': describeBodySensorLocation,
  '2acc': describeFtmsFeature,
  '2ad3': describeTrainingStatus,
  '2ad4': describeSpeedRange,
  '2ad5': describeInclinationRange,
  '2ad6': describeResistanceRange,
  '2ad7': describeHeartRateRange,
  '2ad8': describePowerRange,
};

export function describeGattValue(uuid: string, bytes: Uint8Array): string {
  const decoder = VALUE_DECODERS[uuid];
  if (decoder) return decoder(bytes);
  if (STRING_CHARACTERISTICS.has(uuid)) {
    return JSON.stringify(decodeUtf8(bytes));
  }
  return toHex(bytes);
}

/** Render a discovered GATT tree plus the device-info/FTMS summary. */
export function presentGattTree(tree: GattTree): string[] {
  const lines: string[] = [
    '',
    `Discovered ${tree.services.length} service(s) on ${tree.deviceName}`,
    '',
  ];
  const values = new Map<string, Uint8Array>();

  for (const service of tree.services) {
    lines.push(`Service 0x${service.uuid}  ${serviceName(service.uuid)}`);
    for (const characteristic of service.characteristics) {
      const properties = characteristic.properties.join(', ') || 'none';
      lines.push(
        `  Characteristic 0x${characteristic.uuid}  ${characteristicName(
          characteristic.uuid,
        )}  [${properties}]`,
      );
      for (const descriptor of characteristic.descriptors) {
        lines.push(
          `    Descriptor 0x${descriptor.uuid}  ${descriptorName(
            descriptor.uuid,
          )}`,
        );
      }
      if (characteristic.value !== undefined) {
        values.set(characteristic.uuid, characteristic.value);
        lines.push(
          `    value: ${describeGattValue(
            characteristic.uuid,
            characteristic.value,
          )}`,
        );
      } else if (characteristic.valueError !== undefined) {
        lines.push(`    value: <${characteristic.valueError}>`);
      }
    }
    lines.push('');
  }

  if (tree.descriptorDiscoveryUnavailable) {
    lines.push('    (descriptor discovery is not available on this platform)');
    lines.push('');
  }

  lines.push(...presentGattSummary(tree, values));
  return lines;
}

function presentGattSummary(
  tree: GattTree,
  values: Map<string, Uint8Array>,
): string[] {
  const serviceUuids = new Set(tree.services.map((service) => service.uuid));
  const lines = ['Summary'];
  lines.push(
    `  FTMS service (0x${FTMS_PROTOCOL.serviceUuid16}):      ${
      serviceUuids.has(FTMS_PROTOCOL.serviceUuid16) ? 'yes' : 'no'
    }`,
  );
  lines.push(
    `  Yesoul legacy (0xFFF0):     ${serviceUuids.has('fff0') ? 'yes' : 'no'}`,
  );

  const manufacturer = values.get('2a29');
  if (manufacturer) {
    lines.push(`  Manufacturer:               ${decodeUtf8(manufacturer)}`);
  }
  const model = values.get('2a24');
  if (model) {
    lines.push(`  Model:                      ${decodeUtf8(model)}`);
  }
  const feature = values.get('2acc');
  if (feature) {
    lines.push(`  FTMS features:              ${describeFtmsFeature(feature)}`);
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
    if (value) {
      lines.push(`  ${label.padEnd(28)}${describeGattValue(uuid, value)}`);
    }
  }

  if (
    serviceUuids.has(FTMS_PROTOCOL.serviceUuid16) &&
    !values.has('2acc')
  ) {
    lines.push(
      '  (FTMS Feature characteristic is present but was not readable)',
    );
  }
  return lines;
}
