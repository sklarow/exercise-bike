import assert from 'node:assert/strict';
import test from 'node:test';

import { DEVICE_CONFIG } from '../config/device.config';
import type { AdvertisedDevice } from '../ports/ble';
import {
  pickBike,
  pickHeartRateStrap,
  rankDevice,
  rankDevices,
  rankHeartRateStrap,
} from './device-ranking';

function device(
  overrides: Partial<AdvertisedDevice> = {},
): AdvertisedDevice {
  return {
    id: 'dev-1',
    name: '',
    rssi: -50,
    serviceUuids: [],
    ...overrides,
  };
}

test('strict name match is the strongest signal', () => {
  const ranked = rankDevice(device({ name: 'YS_G1_123' }));
  assert.equal(ranked.score, DEVICE_CONFIG.ranking.strictName);
  assert.deepEqual(ranked.reasons, ['name matches YESOUL/YS_G1']);
});

test('loose name match ranks below the strict pattern', () => {
  const ranked = rankDevice(device({ name: 'My Yesoul Bike' }));
  assert.equal(ranked.score, DEVICE_CONFIG.ranking.looseName);
  assert.deepEqual(ranked.reasons, ['name contains "yesoul"']);
});

test('company id and service advertisements add their rankings', () => {
  const ranked = rankDevice(
    device({
      manufacturerId: DEVICE_CONFIG.companyId,
      serviceUuids: ['1826', '1818', '1816'],
    }),
  );
  assert.equal(
    ranked.score,
    DEVICE_CONFIG.ranking.company +
      DEVICE_CONFIG.ranking.ftms +
      DEVICE_CONFIG.ranking.cyclingPower +
      DEVICE_CONFIG.ranking.csc,
  );
  assert.deepEqual(ranked.reasons, [
    'Yesoul company id 0x027d',
    'advertises FTMS (0x1826)',
    'advertises Cycling Power (0x1818)',
    'advertises CSC (0x1816)',
  ]);
});

test('rankDevices sorts best first and breaks ties by id', () => {
  const ranked = rankDevices([
    device({ id: 'b' }),
    device({ id: 'a' }),
    device({ id: 'c', name: 'YESOUL S3' }),
  ]);
  assert.deepEqual(
    ranked.map((entry) => entry.device.id),
    ['c', 'a', 'b'],
  );
});

test('pickBike prefers a name filter and is case-insensitive', () => {
  const devices = [
    device({ id: 'one', name: 'Treadmill' }),
    device({ id: 'two', name: 'YS_G1_123' }),
  ];
  assert.equal(pickBike(devices, 'ys_g1')?.id, 'two');
});

test('pickBike throws when the name filter matches nothing', () => {
  assert.throws(
    () => pickBike([device({ name: 'Treadmill' })], 'yesoul'),
    /No device whose name contains "yesoul" was found\./,
  );
});

test('pickBike ignores devices below the minimum score', () => {
  assert.equal(pickBike([device({ name: 'Treadmill' })]), undefined);
});

test('pickBike returns the highest-ranked bike', () => {
  const devices = [
    device({ id: 'ftms', serviceUuids: ['1826'] }),
    device({ id: 'yesoul', name: 'YESOUL S3' }),
  ];
  assert.equal(pickBike(devices)?.id, 'yesoul');
});

test('ranks a Polar heart-rate strap separately from the bike', () => {
  const ranked = rankHeartRateStrap(
    device({
      id: 'hr-1',
      name: 'Polar H9 E315882B',
      serviceUuids: ['180d', 'feee'],
      manufacturerId: 107,
    }),
  );

  assert.equal(ranked.score, 180);
  assert.deepEqual(ranked.reasons, [
    'advertises Heart Rate (0x180d)',
    'name matches Polar/H9',
    'Polar company id 0x006b',
  ]);
  assert.equal(rankDevice(ranked.device).score, 0);
  assert.equal(pickBike([ranked.device]), undefined);
});

test('pickHeartRateStrap uses a name filter and ignores unrelated devices', () => {
  const strap = device({
    id: 'hr-1',
    name: 'Polar H9 E315882B',
    serviceUuids: ['180d'],
  });
  assert.equal(pickHeartRateStrap([strap], 'polar')?.id, 'hr-1');
  assert.throws(
    () => pickHeartRateStrap([strap], 'nope'),
    /No heart-rate strap whose name contains "nope" was found\./,
  );

  assert.equal(
    pickHeartRateStrap([device({ name: 'Treadmill', serviceUuids: [] })]),
    undefined,
  );
});
