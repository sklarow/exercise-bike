import noble from '@stoprocent/noble';
import type { Noble, Peripheral } from '@stoprocent/noble';

import { CLI_CONFIG } from '../../config/cli.config';
import { normalizeUuid } from '../../format/uuid';
import { delay } from '../../platform/async';
import type { AdvertisedDevice, BleScanner } from '../../ports/ble';
import { PeripheralRegistry } from './registry';

/** Noble-backed scanner; converts peripherals to plain advertised devices. */
export class NobleScanner implements BleScanner {
  constructor(
    private readonly registry: PeripheralRegistry,
    private readonly adapter: Noble = noble,
  ) {}

  async ensureReady(
    timeoutMs = CLI_CONFIG.adapterPowerOnTimeoutMs,
  ): Promise<void> {
    if (this.adapter.state !== 'poweredOn') {
      try {
        await this.adapter.waitForPoweredOnAsync(timeoutMs);
      } catch {
        throw new Error(adapterHint(this.adapter.state));
      }
    }
  }

  /**
   * Scan for `durationMs`, returning every distinct peripheral seen.
   *
   * Pass `serviceFilter` to let CoreBluetooth do the matching. That is the only
   * reliable way to find FTMS devices on macOS, which reports an empty
   * `advertisement.serviceUuids` for every peripheral.
   */
  async scan(
    durationMs: number,
    serviceFilter: string[] = [],
  ): Promise<AdvertisedDevice[]> {
    const seen = new Map<string, Peripheral>();
    const onDiscover = (peripheral: Peripheral): void => {
      seen.set(peripheral.id, peripheral);
    };

    this.adapter.on('discover', onDiscover);
    try {
      await this.adapter.startScanningAsync(serviceFilter, true);
      await delay(durationMs);
    } finally {
      await this.adapter.stopScanningAsync().catch(() => undefined);
      this.adapter.removeListener('discover', onDiscover);
    }

    return [...seen.values()].map((peripheral) =>
      this.registry.remember(advertisedDevice(peripheral), peripheral),
    );
  }
}

function advertisedDevice(peripheral: Peripheral): AdvertisedDevice {
  const advertisement = peripheral.advertisement;
  return {
    id: peripheral.id,
    name: advertisement.localName ?? '',
    rssi: peripheral.rssi,
    serviceUuids: (advertisement.serviceUuids ?? []).map(normalizeUuid),
    manufacturerId: manufacturerId(advertisement.manufacturerData),
  };
}

function manufacturerId(data: Buffer | undefined): number | undefined {
  if (!data || data.length < 2) return undefined;
  return data.readUInt16LE(0);
}

function adapterHint(state: string): string {
  switch (state) {
    case 'unauthorized':
      return 'Bluetooth access denied. Open System Settings > Privacy & Security > Bluetooth, enable your terminal app, then rerun.';
    case 'poweredOff':
      return 'Bluetooth is off. Turn it on and rerun.';
    case 'unsupported':
      return 'This machine does not support Bluetooth LE.';
    default:
      return `Bluetooth adapter is not ready (state: ${state}).`;
  }
}
