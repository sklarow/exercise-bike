import { CLI_CONFIG } from '../../config/cli.config';
import { FTMS_PROTOCOL } from '../../config/protocol.config';
import { describeDevice } from '../../format/device';
import { errorMessage } from '../../format/error';
import { normalizeUuid } from '../../format/uuid';
import { withTimeout } from '../../platform/async';
import type {
  AdvertisedDevice,
  BleConnection,
  IndoorBikeDataNotifications,
  IndoorBikeDataSubscription,
} from '../../ports/ble';
import { PeripheralRegistry } from './registry';

/** Noble-backed connection and Indoor Bike Data notification adapter. */
export class NobleConnection
  implements BleConnection, IndoorBikeDataNotifications
{
  constructor(private readonly registry: PeripheralRegistry) {}

  async connect(device: AdvertisedDevice): Promise<void> {
    const peripheral = this.registry.get(device);
    if (peripheral.state === 'connected') return;
    await withTimeout(
      peripheral.connectAsync(),
      CLI_CONFIG.connectTimeoutMs,
      `Connecting to ${describeDevice(device)}`,
    );
  }

  async disconnect(device: AdvertisedDevice): Promise<void> {
    const peripheral = this.registry.get(device);
    if (peripheral.state !== 'connected') return;
    await withTimeout(
      peripheral.disconnectAsync(),
      CLI_CONFIG.disconnectTimeoutMs,
      'Disconnecting',
    ).catch(() => undefined);
  }

  async subscribe(
    device: AdvertisedDevice,
    onPacket: (packet: Uint8Array) => void,
  ): Promise<IndoorBikeDataSubscription> {
    const peripheral = this.registry.get(device);
    const { services } =
      await peripheral.discoverAllServicesAndCharacteristicsAsync();

    const ftms = services.find(
      (service) =>
        normalizeUuid(service.uuid) === FTMS_PROTOCOL.serviceUuid16,
    );
    if (!ftms) {
      throw new Error(
        'FTMS service (0x1826) not found. Run `npm run dump` to inspect what this bike exposes.',
      );
    }

    const indoorBikeData = ftms.characteristics.find(
      (characteristic) =>
        normalizeUuid(characteristic.uuid) ===
        FTMS_PROTOCOL.indoorBikeDataUuid16,
    );
    if (!indoorBikeData) {
      throw new Error(
        'Indoor Bike Data (0x2AD2) not found. Run `npm run dump` to inspect the FTMS service.',
      );
    }

    const onData = (buffer: Buffer, isNotification: boolean): void => {
      if (isNotification) onPacket(buffer);
    };
    indoorBikeData.on('data', onData);
    try {
      await indoorBikeData.subscribeAsync();
    } catch (error) {
      indoorBikeData.removeListener('data', onData);
      throw new Error(
        `Could not subscribe to Indoor Bike Data (0x2AD2): ${errorMessage(error)}`,
      );
    }

    return {
      unsubscribe: async () => {
        indoorBikeData.removeListener('data', onData);
        await indoorBikeData.unsubscribeAsync().catch(() => undefined);
      },
      onDisconnect: (listener) => {
        const handler = (): void => listener();
        peripheral.once('disconnect', handler);
        return () => peripheral.removeListener('disconnect', handler);
      },
    };
  }
}
