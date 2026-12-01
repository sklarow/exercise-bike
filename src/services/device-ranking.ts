import {
  DEVICE_CONFIG,
  HEART_RATE_DEVICE_CONFIG,
} from '../config/device.config';
import {
  FTMS_PROTOCOL,
  HEART_RATE_PROTOCOL,
} from '../config/protocol.config';
import type { AdvertisedDevice } from '../ports/ble';

export interface RankedDevice {
  device: AdvertisedDevice;
  score: number;
  reasons: string[];
}

/**
 * Rank how likely a device is to be the bike. Name matches are strongest; a
 * bare FTMS advertisement is only a weak hint because treadmills use it too.
 * Operates on plain advertised data so it stays independent of noble.
 */
export function rankDevice(device: AdvertisedDevice): RankedDevice {
  const reasons: string[] = [];
  const ranking = DEVICE_CONFIG.ranking;
  let score = 0;

  if (DEVICE_CONFIG.strictNamePattern.test(device.name)) {
    score += ranking.strictName;
    reasons.push('name matches YESOUL/YS_G1');
  } else if (DEVICE_CONFIG.looseNamePattern.test(device.name)) {
    score += ranking.looseName;
    reasons.push('name contains "yesoul"');
  }

  if (device.manufacturerId === DEVICE_CONFIG.companyId) {
    score += ranking.company;
    reasons.push('Yesoul company id 0x027d');
  }
  if (device.serviceUuids.includes(FTMS_PROTOCOL.serviceUuid16)) {
    score += ranking.ftms;
    reasons.push('advertises FTMS (0x1826)');
  }
  if (device.serviceUuids.includes(FTMS_PROTOCOL.cyclingPowerServiceUuid16)) {
    score += ranking.cyclingPower;
    reasons.push('advertises Cycling Power (0x1818)');
  }
  if (device.serviceUuids.includes(FTMS_PROTOCOL.cscServiceUuid16)) {
    score += ranking.csc;
    reasons.push('advertises CSC (0x1816)');
  }

  return { device, score, reasons };
}

/** Rank every device, best first, with a stable id tie-break. */
export function rankDevices(devices: AdvertisedDevice[]): RankedDevice[] {
  return devices
    .map(rankDevice)
    .sort(
      (a, b) =>
        b.score - a.score || a.device.id.localeCompare(b.device.id),
    );
}

/**
 * Pick the most likely bike. A name filter is authoritative and throws when it
 * matches nothing; otherwise the best ranking must clear the minimum score.
 */
export function pickBike(
  devices: AdvertisedDevice[],
  nameFilter?: string,
): AdvertisedDevice | undefined {
  if (nameFilter) {
    const needle = nameFilter.toLowerCase();
    const match = devices.find((device) =>
      device.name.toLowerCase().includes(needle),
    );
    if (match) return match;
    throw new Error(`No device whose name contains "${nameFilter}" was found.`);
  }

  const best = rankDevices(devices)[0];
  return best && best.score >= DEVICE_CONFIG.ranking.minScore
    ? best.device
    : undefined;
}

/**
 * Rank how likely a device is to be a heart-rate strap. Separate from bike
 * ranking so a strap can never be selected as the bike.
 */
export function rankHeartRateStrap(
  device: AdvertisedDevice,
): RankedDevice {
  const reasons: string[] = [];
  const ranking = HEART_RATE_DEVICE_CONFIG.ranking;
  let score = 0;

  if (device.serviceUuids.includes(HEART_RATE_PROTOCOL.serviceUuid16)) {
    score += ranking.heartRateService;
    reasons.push('advertises Heart Rate (0x180d)');
  }
  if (HEART_RATE_DEVICE_CONFIG.namePattern.test(device.name)) {
    score += ranking.polarName;
    reasons.push('name matches Polar/H9');
  }
  if (device.manufacturerId === HEART_RATE_DEVICE_CONFIG.companyId) {
    score += ranking.company;
    reasons.push('Polar company id 0x006b');
  }

  return { device, score, reasons };
}

export function pickHeartRateStrap(
  devices: AdvertisedDevice[],
  nameFilter?: string,
): AdvertisedDevice | undefined {
  if (nameFilter) {
    const needle = nameFilter.toLowerCase();
    const match = devices.find((device) =>
      device.name.toLowerCase().includes(needle),
    );
    if (match) return match;
    throw new Error(
      `No heart-rate strap whose name contains "${nameFilter}" was found.`,
    );
  }

  const best = devices
    .map(rankHeartRateStrap)
    .sort(
      (a, b) =>
        b.score - a.score || a.device.id.localeCompare(b.device.id),
    )[0];
  return best &&
    best.score >= HEART_RATE_DEVICE_CONFIG.ranking.minScore
    ? best.device
    : undefined;
}
