import assert from 'node:assert/strict';
import test from 'node:test';

import {
  decodeHeartRateMeasurement,
  HeartRateDecodeError,
} from './decoder';

function bytes(...values: number[]): Uint8Array {
  return new Uint8Array(values);
}

test('decodes an 8-bit heart rate with unsupported contact', () => {
  const measurement = decodeHeartRateMeasurement(bytes(0x00, 72));
  assert.deepEqual(measurement, {
    flags: 0,
    bpm: 72,
    contact: 'unsupported',
    rrIntervalsMs: [],
    energyExpendedKj: undefined,
  });
});

test('maps the sensor-contact flag bits', () => {
  assert.equal(
    decodeHeartRateMeasurement(bytes(0x06, 80)).contact,
    'contact',
  );
  assert.equal(
    decodeHeartRateMeasurement(bytes(0x02, 80)).contact,
    'no-contact',
  );
  assert.equal(
    decodeHeartRateMeasurement(bytes(0x00, 80)).contact,
    'unsupported',
  );
});

test('decodes a 16-bit heart rate', () => {
  assert.equal(
    decodeHeartRateMeasurement(bytes(0x01, 0xc8, 0x00)).bpm,
    200,
  );
});

test('decodes energy expended in kilojoules', () => {
  assert.equal(
    decodeHeartRateMeasurement(bytes(0x08, 72, 45, 0)).energyExpendedKj,
    45,
  );
});

test('decodes RR intervals from 1/1024 s units to milliseconds', () => {
  const measurement = decodeHeartRateMeasurement(
    bytes(0x10, 72, 0x00, 0x04, 0x00, 0x02),
  );
  assert.deepEqual(measurement.rrIntervalsMs, [1000, 500]);
});

test('decodes all optional fields together', () => {
  const measurement = decodeHeartRateMeasurement(
    bytes(0x1f, 0xc8, 0x00, 45, 0, 0x00, 0x04),
  );
  assert.equal(measurement.bpm, 200);
  assert.equal(measurement.contact, 'contact');
  assert.equal(measurement.energyExpendedKj, 45);
  assert.deepEqual(measurement.rrIntervalsMs, [1000]);
});

test('preserves bpm zero and ignores reserved flags', () => {
  assert.equal(decodeHeartRateMeasurement(bytes(0x00, 0)).bpm, 0);
  assert.equal(decodeHeartRateMeasurement(bytes(0xe0, 70)).bpm, 70);
});

test('throws on truncated packets', () => {
  assert.throws(
    () => decodeHeartRateMeasurement(bytes()),
    (error: unknown) =>
      error instanceof HeartRateDecodeError &&
      /truncated at byte 0: needed 1/.test(error.message),
  );
  assert.throws(
    () => decodeHeartRateMeasurement(bytes(0x01, 50)),
    /truncated at byte 1: needed 2/,
  );
  assert.throws(
    () => decodeHeartRateMeasurement(bytes(0x08, 72)),
    /truncated at byte 2: needed 2/,
  );
});

test('throws on an odd RR byte count', () => {
  assert.throws(
    () => decodeHeartRateMeasurement(bytes(0x10, 72, 0x00)),
    /RR interval field has an odd byte length \(1\)/,
  );
});
