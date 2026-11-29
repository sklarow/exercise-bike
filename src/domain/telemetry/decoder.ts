/**
 * Decoder for the Bluetooth SIG FTMS "Indoor Bike Data" characteristic (0x2AD2).
 * Field order and widths follow FTMS 1.0; no BLE imports.
 */
import { FTMS_PROTOCOL } from '../../config/protocol.config';
import type {
  DecodedIndoorBikeData,
  IndoorBikeData,
  TrainingStatus,
} from './types';

const TRAINING_STATUS_LABELS: Record<number, string> = {
  0x00: 'Other',
  0x01: 'Idle',
  0x02: 'Warming Up',
  0x03: 'Low Intensity Interval',
  0x04: 'High Intensity Interval',
  0x05: 'Recovery Interval',
  0x06: 'Isometric',
  0x07: 'Heart Rate Control',
  0x08: 'Fitness Test',
  0x09: 'Speed Outside Control Region - Low',
  0x0a: 'Speed Outside Control Region - High',
  0x0b: 'Cool Down',
  0x0c: 'Watt Control',
  0x0d: 'Manual Mode',
  0x0e: 'Pre-Workout',
  0x0f: 'Post-Workout',
};

/** Decode FTMS Training Status (0x2AD3): flags byte, then status byte. */
export function decodeTrainingStatus(bytes: Uint8Array): TrainingStatus {
  if (bytes.length < 2) {
    throw new FtmsDecodeError(
      `Training Status needs 2 bytes, got ${bytes.length}`,
    );
  }
  const flags = bytes[0];
  const code = bytes[1];
  return {
    code,
    label:
      TRAINING_STATUS_LABELS[code] ??
      `Unknown (0x${code.toString(16).padStart(2, '0')})`,
    stringPending: (flags & 0x01) !== 0,
  };
}

export class FtmsDecodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FtmsDecodeError';
  }
}

const UNAVAILABLE_U16 = FTMS_PROTOCOL.unavailableU16;
const UNAVAILABLE_U8 = FTMS_PROTOCOL.unavailableU8;

export function decodeIndoorBikeData(
  bytes: Uint8Array,
): DecodedIndoorBikeData {
  let offset = 0;

  const need = (count: number): void => {
    if (offset + count > bytes.length) {
      throw new FtmsDecodeError(
        `Indoor Bike Data truncated at byte ${offset}: needed ${count}, have ${
          bytes.length - offset
        }`,
      );
    }
  };
  const u8 = (): number => {
    need(1);
    return bytes[offset++];
  };
  const u16 = (): number => {
    need(2);
    const value = bytes[offset] | (bytes[offset + 1] << 8);
    offset += 2;
    return value;
  };
  const u24 = (): number => {
    need(3);
    const value =
      bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
    offset += 3;
    return value;
  };
  const s16 = (): number => {
    const value = u16();
    return value >= 0x8000 ? value - 0x10000 : value;
  };

  const flags = u16();
  const data: IndoorBikeData = {};

  // Bit 0 is the "More Data" bit and is inverted: instantaneous speed is
  // present when it is CLEAR, unlike every other field.
  if ((flags & 0x0001) === 0) {
    data.instantaneousSpeed = u16() / FTMS_PROTOCOL.speedScale;
  }
  if (flags & 0x0002) {
    data.averageSpeed = u16() / FTMS_PROTOCOL.speedScale;
  }
  if (flags & 0x0004) {
    data.instantaneousCadence = u16() / FTMS_PROTOCOL.cadenceScale;
  }
  if (flags & 0x0008) {
    data.averageCadence = u16() / FTMS_PROTOCOL.cadenceScale;
  }
  if (flags & 0x0010) data.totalDistance = u24();
  if (flags & 0x0020) data.resistanceLevel = s16();
  if (flags & 0x0040) data.instantaneousPower = s16();
  if (flags & 0x0080) data.averagePower = s16();

  if (flags & 0x0100) {
    const total = u16();
    const perHour = u16();
    const perMinute = u8();
    if (total !== UNAVAILABLE_U16) data.totalEnergy = total;
    if (perHour !== UNAVAILABLE_U16) data.energyPerHour = perHour;
    if (perMinute !== UNAVAILABLE_U8) data.energyPerMinute = perMinute;
  }

  if (flags & 0x0200) {
    const heartRate = u8();
    if (heartRate !== UNAVAILABLE_U8) data.heartRate = heartRate;
  }
  if (flags & 0x0400) {
    const met = u8();
    if (met !== UNAVAILABLE_U8) {
      data.metabolicEquivalent =
        met / FTMS_PROTOCOL.metabolicEquivalentScale;
    }
  }
  if (flags & 0x0800) data.elapsedTime = u16();
  if (flags & 0x1000) data.remainingTime = u16();

  return { flags, data };
}
