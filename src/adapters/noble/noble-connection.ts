import { CLI_CONFIG } from '../../config/cli.config';
import {
  FTMS_PROTOCOL,
  HEART_RATE_PROTOCOL,
} from '../../config/protocol.config';
import { describeDevice } from '../../format/device';
import { errorMessage } from '../../format/error';
import { normalizeUuid } from '../../format/uuid';
import { withTimeout } from '../../platform/async';
import type {
  AdvertisedDevice,
  BleConnection,
  BleNotificationSubscription,
  HeartRateNotifications,
  IndoorBikeDataNotifications,
} from '../../ports/ble';
import { PeripheralRegistry } from './registry';

interface SubscribeMessages {
  missingService: string;
  missingCharacteristic: string;
  subscribeLabel: string;
}

/** Noble-backed connection, bike notifications, and heart-rate notifications. */
export class NobleConnection
  implements BleConnection, IndoorBikeDataNotifications, HeartRateNotifications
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
  ): Promise<BleNotificationSubscription> {
    return this.subscribeCharacteristic(
      device,
      FTMS_PROTOCOL.serviceUuid16,
      FTMS_PROTOCOL.indoorBikeDataUuid16,
      onPacket,
      {
        missingService:
          'FTMS service (0x1826) not found. Run `npm run dump` to inspect what this bike exposes.',
        missingCharacteristic:
          'Indoor Bike Data (0x2AD2) not found. Run `npm run dump` to inspect the FTMS service.',
        subscribeLabel: 'Indoor Bike Data (0x2AD2)',
      },
    );
  }

  async subscribeHeartRate(
    device: AdvertisedDevice,
    onPacket: (packet: Uint8Array) => void,
  ): Promise<BleNotificationSubscription> {
    return this.subscribeCharacteristic(
      device,
      HEART_RATE_PROTOCOL.serviceUuid16,
      HEART_RATE_PROTOCOL.measurementUuid16,
      onPacket,
      {
        missingService:
          'Heart Rate service (0x180D) not found. Wear the strap and close any other app using it.',
        missingCharacteristic:
          'Heart Rate Measurement (0x2A37) not found. Run `npm run dump -- --name <strap>` to inspect it.',
        subscribeLabel: 'Heart Rate Measurement (0x2A37)',
      },
    );
  }

  private async subscribeCharacteristic(
    device: AdvertisedDevice,
    serviceUuid16: string,
    characteristicUuid16: string,
    onPacket: (packet: Uint8Array) => void,
    messages: SubscribeMessages,
  ): Promise<BleNotificationSubscription> {
    const peripheral = this.registry.get(device);
    const { services } =
      await peripheral.discoverAllServicesAndCharacteristicsAsync();

    const service = services.find(
      (candidate) => normalizeUuid(candidate.uuid) === serviceUuid16,
    );
    if (!service) throw new Error(messages.missingService);

    const characteristic = service.characteristics.find(
      (candidate) =>
        normalizeUuid(candidate.uuid) === characteristicUuid16,
    );
    if (!characteristic) throw new Error(messages.missingCharacteristic);

    const onData = (buffer: Buffer, isNotification: boolean): void => {
      if (isNotification) onPacket(buffer);
    };
    characteristic.on('data', onData);
    try {
      await characteristic.subscribeAsync();
    } catch (error) {
      characteristic.removeListener('data', onData);
      throw new Error(
        `Could not subscribe to ${messages.subscribeLabel}: ${errorMessage(error)}`,
      );
    }

    return {
      unsubscribe: async () => {
        characteristic.removeListener('data', onData);
        await characteristic.unsubscribeAsync().catch(() => undefined);
      },
      onDisconnect: (listener) => {
        const handler = (): void => listener();
        peripheral.once('disconnect', handler);
        return () => peripheral.removeListener('disconnect', handler);
      },
    };
  }
}
