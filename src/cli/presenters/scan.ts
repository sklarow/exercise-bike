import { pickBike, rankDevices } from '../../services/device-ranking';
import { DEVICE_CONFIG } from '../../config/device.config';
import { describeDevice } from '../../format/device';
import type { AdvertisedDevice } from '../../ports/ble';

export function scanningLine(timeoutMs: number): string {
  return `Scanning for ${timeoutMs / 1000}s...`;
}

export function foundLine(device: AdvertisedDevice): string {
  return `Found ${describeDevice(device)}`;
}

export function noNameMatchLine(): string {
  return 'No name match. Retrying with an FTMS (0x1826) service filter...';
}

export function onlyFtmsLine(device: AdvertisedDevice): string {
  return `Found ${describeDevice(device)} (only device advertising FTMS)`;
}

export function multipleFtmsError(devices: AdvertisedDevice[]): Error {
  const list = devices.map(describeDevice).join('\n  ');
  return new Error(
    `Multiple FTMS devices found:\n  ${list}\nRerun with --name <substring> to choose one.`,
  );
}

export function noDevicesError(): Error {
  return new Error(
    'No BLE devices found. Pedal once to wake the bike and make sure the YESOUL app is disconnected.',
  );
}

export function noBikeError(): Error {
  return new Error(
    'No Yesoul bike found. Pedal once to wake it, disconnect the YESOUL app, or pass --name <substring>.',
  );
}

/** Full scan report: candidates, bike choice, and the macOS services note. */
export function presentScan(devices: AdvertisedDevice[]): string[] {
  if (devices.length === 0) return [noDevicesError().message];

  const lines = [''];
  for (const { device, score, reasons } of rankDevices(devices)) {
    const name = (device.name || '(no name)').padEnd(26);
    const services = device.serviceUuids.join(', ') || '-';
    const flag = score >= DEVICE_CONFIG.ranking.starScore ? '*' : ' ';
    lines.push(
      `${flag} ${name} rssi ${String(device.rssi).padStart(4)}  services: ${services}`,
    );
    const company =
      device.manufacturerId === undefined
        ? ''
        : `  company: 0x${device.manufacturerId.toString(16).padStart(4, '0')}`;
    lines.push(`    id: ${device.id}${company}`);
    if (reasons.length > 0) lines.push(`    matches: ${reasons.join('; ')}`);
  }

  lines.push('');
  const bike = pickBike(devices);
  lines.push(
    bike
      ? `Bike candidate: ${describeDevice(bike)}`
      : 'No Yesoul-looking device found. Try --name <substring> if it advertises under another name.',
  );

  if (devices.every((device) => device.serviceUuids.length === 0)) {
    lines.push(
      'Note: macOS does not expose advertised service UUIDs, so the services column stays empty here.',
    );
  }
  return lines;
}
