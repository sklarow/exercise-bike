import type { Peripheral } from '@stoprocent/noble';

import type { AdvertisedDevice } from '../../ports/ble';

/**
 * Maps plain advertised devices back to their noble peripherals. Commands only
 * see the plain device, so the adapter keeps the native handle here.
 */
export class PeripheralRegistry {
  private readonly peripherals = new WeakMap<AdvertisedDevice, Peripheral>();

  remember(device: AdvertisedDevice, peripheral: Peripheral): AdvertisedDevice {
    this.peripherals.set(device, peripheral);
    return device;
  }

  get(device: AdvertisedDevice): Peripheral {
    const peripheral = this.peripherals.get(device);
    if (!peripheral) {
      throw new Error(
        `Unknown BLE device ${device.id}. Rescan before connecting.`,
      );
    }
    return peripheral;
  }
}
