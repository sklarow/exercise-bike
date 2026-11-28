import assert from 'node:assert/strict';
import test from 'node:test';

import {
  clampAge,
  heartRateIntensity,
  heartRateZone,
  heartRateZoneColor,
  heartRateZoneRange,
  maxHeartRate,
  mixHex,
  zoneColor,
} from './hr-zones';

test('max heart rate is 220 minus age', () => {
  assert.equal(maxHeartRate(35), 185);
  assert.equal(maxHeartRate(20), 200);
  assert.equal(maxHeartRate(0), 210); // clamped to age 10
  assert.equal(maxHeartRate(120), 120); // clamped to age 100
  assert.equal(clampAge(Number.NaN), 35);
});

test('maps bpm to the standard five zones', () => {
  const maxHr = 200; // age 20
  assert.equal(heartRateZone(99, maxHr), 0); // 49.5%
  assert.equal(heartRateZone(100, maxHr), 1); // 50%
  assert.equal(heartRateZone(119, maxHr), 1);
  assert.equal(heartRateZone(120, maxHr), 2); // 60%
  assert.equal(heartRateZone(140, maxHr), 3); // 70%
  assert.equal(heartRateZone(160, maxHr), 4); // 80%
  assert.equal(heartRateZone(180, maxHr), 5); // 90%
  assert.equal(heartRateZone(210, maxHr), 5);
});

test('zone ranges are contiguous and inclusive', () => {
  const maxHr = 200;
  assert.deepEqual(heartRateZoneRange(1, maxHr), [100, 119]);
  assert.deepEqual(heartRateZoneRange(2, maxHr), [120, 139]);
  assert.deepEqual(heartRateZoneRange(3, maxHr), [140, 159]);
  assert.deepEqual(heartRateZoneRange(4, maxHr), [160, 179]);
  assert.deepEqual(heartRateZoneRange(5, maxHr), [180, 199]);
});

test('zone colour runs continuously through the five colours', () => {
  assert.equal(heartRateZoneColor(100, 200), '#5bc8ff'); // 50%
  assert.equal(heartRateZoneColor(150, 200), '#ffe14d'); // 75%
  assert.equal(heartRateZoneColor(200, 200), '#ff4d4d'); // 100%
  assert.equal(heartRateIntensity(100, 200), 0);
  assert.equal(heartRateIntensity(150, 200), 0.5);
  assert.equal(heartRateIntensity(200, 200), 1);
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
});

test('zone colors follow the five-zone palette', () => {
  assert.equal(zoneColor(1), '#5bc8ff');
  assert.equal(zoneColor(2), '#2fd66f');
  assert.equal(zoneColor(3), '#ffe14d');
  assert.equal(zoneColor(4), '#ff9a3d');
  assert.equal(zoneColor(5), '#ff4d4d');
  assert.equal(zoneColor(0), '#898781');
});
