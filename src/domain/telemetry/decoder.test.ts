import assert from 'node:assert/strict';
import test from 'node:test';

import { formatBikeState } from '../../format/bike-state';
import { formatDuration } from '../../format/duration';
import {
  decodeIndoorBikeData,
  decodeTrainingStatus,
  FtmsDecodeError,
} from './decoder';
import { mergeBikeState } from './merge';
import type { BikeState } from './types';

/**
 * Packets taken from TrackMyIndoorWorkout's test/yesoul_s3_test.dart, whose
 * expected values come from a Yesoul S3. The bike alternates two packet shapes.
 */

// Type A: flags 0x0800 -> instantaneous speed + elapsed time
const speedPackets: Array<{ bytes: number[]; speed: number; elapsed: number }> = [
  { bytes: [0, 8, 22, 10, 53, 0], speed: 25.82, elapsed: 53 },
  { bytes: [0, 8, 40, 8, 119, 0], speed: 20.88, elapsed: 119 },
  { bytes: [0, 8, 0, 0, 122, 0], speed: 0, elapsed: 122 },
];

// Type B: flags 0x01F5 -> cadence + distance + resistance + power + energy
const metricsPackets: Array<{
  bytes: number[];
  cadence: number;
  distance: number;
  resistance: number;
  power: number;
  averagePower: number;
  energy: number;
}> = [
  {
    bytes: [245, 1, 136, 0, 246, 0, 0, 53, 0, 107, 0, 71, 0, 4, 0, 255, 255, 255],
    cadence: 68,
    distance: 246,
    resistance: 53,
    power: 107,
    averagePower: 71,
    energy: 4,
  },
  {
    bytes: [245, 1, 134, 0, 253, 0, 0, 53, 0, 105, 0, 72, 0, 5, 0, 255, 255, 255],
    cadence: 67,
    distance: 253,
    resistance: 53,
    power: 105,
    averagePower: 72,
    energy: 5,
  },
  {
    bytes: [245, 1, 110, 0, 132, 2, 0, 52, 0, 76, 0, 87, 0, 13, 0, 255, 255, 255],
    cadence: 55,
    distance: 644,
    resistance: 52,
    power: 76,
    averagePower: 87,
    energy: 13,
  },
];

test('decodes speed + elapsed packets', () => {
  for (const packet of speedPackets) {
    const { flags, data } = decodeIndoorBikeData(Buffer.from(packet.bytes));
    assert.equal(flags, 0x0800);
    assert.equal(data.instantaneousSpeed, packet.speed);
    assert.equal(data.elapsedTime, packet.elapsed);
    assert.equal(data.instantaneousCadence, undefined);
    assert.equal(data.instantaneousPower, undefined);
    assert.equal(data.totalDistance, undefined);
  }
});

test('decodes cadence + distance + power + energy packets', () => {
  for (const packet of metricsPackets) {
    const { flags, data } = decodeIndoorBikeData(Buffer.from(packet.bytes));
    assert.equal(flags, 0x01f5);
    assert.equal(data.instantaneousCadence, packet.cadence);
    assert.equal(data.totalDistance, packet.distance);
    assert.equal(data.resistanceLevel, packet.resistance);
    assert.equal(data.instantaneousPower, packet.power);
    assert.equal(data.averagePower, packet.averagePower);
    assert.equal(data.totalEnergy, packet.energy);
    assert.equal(data.instantaneousSpeed, undefined);
    assert.equal(data.elapsedTime, undefined);
    // 0xFFFF / 0xFF sentinels must not surface as values
    assert.equal(data.energyPerHour, undefined);
    assert.equal(data.energyPerMinute, undefined);
  }
});

test('merges alternating packet types into one complete state', () => {
  const first = decodeIndoorBikeData(Buffer.from(speedPackets[0].bytes));
  const second = decodeIndoorBikeData(Buffer.from(metricsPackets[0].bytes));

  const afterSpeed = mergeBikeState(undefined, first.data, 1_000);
  const merged = mergeBikeState(afterSpeed, second.data, 2_000);

  assert.equal(merged.instantaneousSpeed, 25.82);
  assert.equal(merged.elapsedTime, 53);
  assert.equal(merged.instantaneousCadence, 68);
  assert.equal(merged.totalDistance, 246);
  assert.equal(merged.instantaneousPower, 107);
  assert.equal(merged.totalEnergy, 4);
  assert.equal(merged.packetCount, 2);
  assert.equal(merged.lastUpdate, 2_000);

  // A later speed packet must not clobber cadence/power from the other type
  const third = decodeIndoorBikeData(Buffer.from(speedPackets[1].bytes));
  const mergedAgain = mergeBikeState(merged, third.data, 3_000);
  assert.equal(mergedAgain.instantaneousSpeed, 20.88);
  assert.equal(mergedAgain.elapsedTime, 119);
  assert.equal(mergedAgain.instantaneousCadence, 68);
  assert.equal(mergedAgain.packetCount, 3);
});

test('decodes a full-featured packet', () => {
  // Bit 0 clear (speed present) plus bits 1-12 set: every field present.
  const flags = 0x1ffe;
  const bytes = [
    flags & 0xff, flags >> 8,           // flags
    0x10, 0x27,                          // speed 100.00 km/h
    0x10, 0x27,                          // avg speed 100.00
    0x78, 0x00,                          // cadence 60 rpm
    0x78, 0x00,                          // avg cadence 60
    0x10, 0x27, 0x00,                    // distance 10000 m
    0x05, 0x00,                          // resistance 5
    0xC8, 0x00,                          // power 200 W
    0x90, 0x01,                          // avg power 400 W
    0x64, 0x00, 0x20, 0x03, 0x0A,        // 100 kcal, 800 kcal/h, 10 kcal/min
    0x50,                                // heart rate 80
    0x5A,                                // 9.0 METs
    0x3C, 0x00,                          // elapsed 60 s
    0x1E, 0x00,                          // remaining 30 s
  ];
  const { flags: decodedFlags, data } = decodeIndoorBikeData(Buffer.from(bytes));
  assert.equal(decodedFlags, 0x1ffe);
  assert.equal(data.instantaneousSpeed, 100);
  assert.equal(data.averageSpeed, 100);
  assert.equal(data.instantaneousCadence, 60);
  assert.equal(data.averageCadence, 60);
  assert.equal(data.totalDistance, 10000);
  assert.equal(data.resistanceLevel, 5);
  assert.equal(data.instantaneousPower, 200);
  assert.equal(data.averagePower, 400);
  assert.equal(data.totalEnergy, 100);
  assert.equal(data.energyPerHour, 800);
  assert.equal(data.energyPerMinute, 10);
  assert.equal(data.heartRate, 80);
  assert.equal(data.metabolicEquivalent, 9);
  assert.equal(data.elapsedTime, 60);
  assert.equal(data.remainingTime, 30);
});

test('rejects truncated packets', () => {
  assert.throws(() => decodeIndoorBikeData(Buffer.from([0])), FtmsDecodeError);
  assert.throws(() => decodeIndoorBikeData(Buffer.from([0, 8, 22])), FtmsDecodeError);
});

test('decodes training status', () => {
  // What the S3 reports while auto-paused: flags 0x00, status 0x01
  assert.deepEqual(decodeTrainingStatus(Buffer.from([0x00, 0x01])), {
    code: 0x01,
    label: 'Idle',
    stringPending: false,
  });
  assert.equal(decodeTrainingStatus(new Uint8Array([0x01, 0x02])).label, 'Warming Up');
  assert.equal(decodeTrainingStatus(new Uint8Array([0x01, 0x02])).stringPending, true);
  assert.match(decodeTrainingStatus(new Uint8Array([0x00, 0x7f])).label, /Unknown/);
  assert.throws(() => decodeTrainingStatus(new Uint8Array([0x00])), FtmsDecodeError);
});

test('formats durations', () => {
  assert.equal(formatDuration(53), '0:53');
  assert.equal(formatDuration(119), '1:59');
  assert.equal(formatDuration(3723), '1:02:03');
  assert.equal(formatDuration(undefined), '-');
});

test('formats a merged state', () => {
  const state: BikeState = {
    instantaneousSpeed: 25.82,
    instantaneousCadence: 68,
    instantaneousPower: 107,
    totalDistance: 246,
    totalEnergy: 4,
    resistanceLevel: 53,
    elapsedTime: 53,
    lastUpdate: 0,
    packetCount: 2,
  };
  const line = formatBikeState(state);
  assert.match(line, /25\.82 km\/h/);
  assert.match(line, /68 rpm/);
  assert.match(line, /107 W/);
  assert.match(line, /246 m/);
  assert.match(line, /4 kcal/);
  assert.match(line, /res\s+53/);
  assert.match(line, /t 0:53/);
  assert.doesNotMatch(line, /undefined|NaN/);
});
