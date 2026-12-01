import type { AdvertisedDevice } from '../ports/ble';

/** `Name [id]`, or a placeholder when the device advertises no name. */
export function describeDevice(device: AdvertisedDevice): string {
  return `${device.name || '(no name)'} [${device.id}]`;
}
