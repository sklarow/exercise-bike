/**
 * Decoder for the Bluetooth SIG FTMS "Indoor Bike Data" characteristic (0x2AD2).
 *
 * Pure functions only — no BLE imports — so it can be tested against captured
 * packets without a bike. Field order and widths follow FTMS 1.0.
 */

export const FTMS_SERVICE_UUID = '1826';
export const INDOOR_BIKE_DATA_UUID = '2ad2';

export interface IndoorBikeData {
  /** km/h */
  instantaneousSpeed?: number;
  /** km/h */
  averageSpeed?: number;
  /** rpm */
  instantaneousCadence?: number;
  /** rpm */
  averageCadence?: number;
  /** metres */
  totalDistance?: number;
  /** raw resistance value; the Yesoul S3 reports a 0-100 knob scale */
  resistanceLevel?: number;
  /** watts */
  instantaneousPower?: number;
  /** watts */
  averagePower?: number;
  /** kcal */
  totalEnergy?: number;
  /** kcal/h */
  energyPerHour?: number;
  /** kcal/min */
  energyPerMinute?: number;
  /** bpm */
  heartRate?: number;
  /** METs */
  metabolicEquivalent?: number;
  /** seconds */
  elapsedTime?: number;
  /** seconds */
  remainingTime?: number;
}

export interface DecodedIndoorBikeData {
  /** raw 16-bit flags word, useful when logging */
  flags: number;
  data: IndoorBikeData;
}

export interface BikeState extends IndoorBikeData {
  /** epoch ms of the last notification folded into this state */
  lastUpdate: number;
  /** number of notifications folded in */
  packetCount: number;
}

export interface TrainingStatus {
  /** raw status code from the characteristic */
  code: number;
  /** human-readable status */
  label: string;
  /** flags bit 0: an optional status string follows the status byte */
  stringPending: boolean;
}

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
    throw new FtmsDecodeError(`Training Status needs 2 bytes, got ${bytes.length}`);
  }
  const flags = bytes[0];
  const code = bytes[1];
  return {
    code,
    label: TRAINING_STATUS_LABELS[code] ?? `Unknown (0x${code.toString(16).padStart(2, '0')})`,
    stringPending: (flags & 0x01) !== 0,
  };
}

export class FtmsDecodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FtmsDecodeError';
  }
}

const UNAVAILABLE_U16 = 0xffff;
const UNAVAILABLE_U8 = 0xff;

export function decodeIndoorBikeData(bytes: Uint8Array): DecodedIndoorBikeData {
  let offset = 0;

  const need = (count: number): void => {
    if (offset + count > bytes.length) {
      throw new FtmsDecodeError(
        `Indoor Bike Data truncated at byte ${offset}: needed ${count}, have ${bytes.length - offset}`,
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
    const value = bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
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
  if ((flags & 0x0001) === 0) data.instantaneousSpeed = u16() / 100;
  if (flags & 0x0002) data.averageSpeed = u16() / 100;
  if (flags & 0x0004) data.instantaneousCadence = u16() / 2;
  if (flags & 0x0008) data.averageCadence = u16() / 2;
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
    if (met !== UNAVAILABLE_U8) data.metabolicEquivalent = met / 10;
  }
  if (flags & 0x0800) data.elapsedTime = u16();
  if (flags & 0x1000) data.remainingTime = u16();

  return { flags, data };
}

function overlay<T extends object>(target: T, source: T): void {
  for (const [key, value] of Object.entries(source)) {
    if (value !== undefined) {
      (target as Record<string, unknown>)[key] = value;
    }
  }
}

/**
 * The Yesoul S3 alternates two packet shapes (speed+time, then
 * cadence+distance+power+energy). Neither is complete on its own, so keep the
 * most recent value seen for every field.
 */
export function mergeBikeState(
  previous: BikeState | undefined,
  next: IndoorBikeData,
  now: number = Date.now(),
): BikeState {
  const merged: BikeState = {
    ...(previous ?? {}),
    lastUpdate: now,
    packetCount: (previous?.packetCount ?? 0) + 1,
  };
  overlay(merged, next);
  return merged;
}

function pad(value: number | undefined, width: number, digits = 0): string {
  if (value === undefined || Number.isNaN(value)) return '-'.padStart(width);
  return value.toFixed(digits).padStart(width);
}

export function formatDuration(totalSeconds: number | undefined): string {
  if (totalSeconds === undefined) return '-';
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const mm = String(minutes).padStart(hours > 0 ? 2 : 1, '0');
  const ss = String(rest).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatBikeState(state: BikeState): string {
  return [
    `${pad(state.instantaneousSpeed, 6, 2)} km/h`,
    `${pad(state.instantaneousCadence, 4)} rpm`,
    `${pad(state.instantaneousPower, 5)} W`,
    `${pad(state.totalDistance, 6)} m`,
    `${pad(state.totalEnergy, 4)} kcal`,
    `res ${pad(state.resistanceLevel, 3)}`,
    `t ${formatDuration(state.elapsedTime)}`,
  ].join('  ');
}
