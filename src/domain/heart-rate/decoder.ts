/**
 * Decoder for the Bluetooth SIG Heart Rate Measurement characteristic
 * (0x2A37). Pure; no BLE imports.
 *
 * Layout (HRS 1.0):
 *   flags: UINT8
 *   bpm: UINT8 or UINT16 (flags bit 0)
 *   energy expended: UINT16 kJ (flags bit 3)
 *   RR intervals: one or more UINT16 in 1/1024 s (flags bit 4)
 *
 * Sensor contact: bits 1-2 are 0 = unsupported, 1 = supported but not
 * detected, 2/3 = supported and detected.
 */
import { HEART_RATE_PROTOCOL } from '../../config/protocol.config';
import type { HeartRateContact, HeartRateMeasurement } from './types';

export class HeartRateDecodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HeartRateDecodeError';
  }
}

export function decodeHeartRateMeasurement(
  bytes: Uint8Array,
): HeartRateMeasurement {
  let offset = 0;

  const need = (count: number): void => {
    if (offset + count > bytes.length) {
      throw new HeartRateDecodeError(
        `Heart Rate Measurement truncated at byte ${offset}: needed ${count}, have ${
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

  const flags = u8();
  const wide = (flags & 0x01) !== 0;
  const bpm = wide ? u16() : u8();

  const contactSupported = (flags & 0x02) !== 0;
  const contactDetected = (flags & 0x04) !== 0;
  const contact: HeartRateContact = !contactSupported
    ? 'unsupported'
    : contactDetected
      ? 'contact'
      : 'no-contact';

  const energyExpendedKj = (flags & 0x08) !== 0 ? u16() : undefined;

  const rrIntervalsMs: number[] = [];
  if ((flags & 0x10) !== 0) {
    const remaining = bytes.length - offset;
    if (remaining % 2 !== 0) {
      throw new HeartRateDecodeError(
        `RR interval field has an odd byte length (${remaining})`,
      );
    }
    while (offset < bytes.length) {
      rrIntervalsMs.push(
        u16() * 1000 * HEART_RATE_PROTOCOL.rrUnitSeconds,
      );
    }
  }

  return { flags, bpm, contact, rrIntervalsMs, energyExpendedKj };
}
