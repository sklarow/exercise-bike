import { DEVICE_CONFIG } from '../../../src/config/device.config';
import { FTMS_PROTOCOL } from '../../../src/config/protocol.config';
import {
  decodeIndoorBikeData,
  decodeTrainingStatus,
} from '../../../src/domain/telemetry/decoder';
import type { TelemetryEvent } from '../../../src/ports/telemetry-source';
import type {
  TelemetryConnectionInfo,
  TelemetrySource,
} from '../../../src/ports/telemetry-source';
import { isWebBluetoothSupported } from '../platform/bluetooth-support';
import {
  findSavedDevice,
  gattUuid,
  listen,
  SavedDeviceUnavailableError,
  type Cleanup,
} from './web-bluetooth-utils';

const FTMS_SERVICE = gattUuid(FTMS_PROTOCOL.serviceUuid16);
const INDOOR_BIKE_DATA = gattUuid(FTMS_PROTOCOL.indoorBikeDataUuid16);
const TRAINING_STATUS = gattUuid(FTMS_PROTOCOL.trainingStatusUuid16);
const BATTERY_SERVICE = gattUuid(FTMS_PROTOCOL.batteryServiceUuid16);
const BATTERY_LEVEL = gattUuid(FTMS_PROTOCOL.batteryLevelUuid16);

/** Web Bluetooth implementation of the normalized telemetry source port. */
export class WebBluetoothTelemetrySource implements TelemetrySource {
  private readonly listeners = new Set<(event: TelemetryEvent) => void>();
  private device?: BluetoothDevice;
  private cleanups: Cleanup[] = [];
  private active = false;

  constructor(
    private readonly savedDeviceId?: string,
    private readonly forcePair = false,
    private readonly allowChooser = true,
  ) {}

  subscribe(listener: (event: TelemetryEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async connect(): Promise<TelemetryConnectionInfo> {
    if (!isWebBluetoothSupported()) {
      throw new Error('This browser does not support Web Bluetooth.');
    }
    if (this.active) {
      return this.info();
    }

    let device =
      !this.forcePair && this.savedDeviceId
        ? await findSavedDevice(this.savedDeviceId)
        : undefined;

    if (!device) {
      if (!this.allowChooser) {
        throw new SavedDeviceUnavailableError(
          'Saved bike is not available yet. Tap Reconnect to choose it.',
        );
      }
      device = await navigator.bluetooth.requestDevice({
        filters: [
          ...DEVICE_CONFIG.webNamePrefixes.map((namePrefix) => ({
            namePrefix,
          })),
          { services: [FTMS_SERVICE] },
        ],
        // A name filter grants no service access on its own.
        optionalServices: [FTMS_SERVICE, BATTERY_SERVICE],
      });
    }

    if (!device.gatt) {
      throw new Error('This device does not expose a GATT server.');
    }

    const server = await device.gatt.connect();
    this.device = device;
    this.active = true;
    this.cleanups = [];

    try {

    const onDisconnected = (): void => {
      if (!this.active) return;
      this.active = false;
      this.release();
      this.emit({ type: 'disconnected' });
    };
    device.addEventListener('gattserverdisconnected', onDisconnected);
    this.cleanups.push(() =>
      device?.removeEventListener('gattserverdisconnected', onDisconnected),
    );

    const ftms = await server.getPrimaryService(FTMS_SERVICE);

    const indoorBikeData = await ftms.getCharacteristic(INDOOR_BIKE_DATA);
    this.cleanups.push(
      listen(indoorBikeData, (bytes) => {
        try {
          const { flags, data } = decodeIndoorBikeData(bytes);
          this.emit({ type: 'data', data, flags });
        } catch (error) {
          this.emit({
            type: 'diagnostic',
            message: 'Indoor Bike Data decode failed',
            error,
          });
        }
      }),
    );
    await indoorBikeData.startNotifications();

    try {
      const trainingStatus = await ftms.getCharacteristic(TRAINING_STATUS);
      this.cleanups.push(
        listen(trainingStatus, (bytes) => {
          try {
            const status = decodeTrainingStatus(bytes);
            this.emit({ type: 'training-status', status });
            this.emit({
              type: 'activity',
              activity:
                status.code === FTMS_PROTOCOL.idleTrainingStatusCode
                  ? 'idle'
                  : 'riding',
            });
          } catch (error) {
            this.emit({
              type: 'diagnostic',
              message: 'Training Status decode failed',
              error,
            });
          }
        }),
      );
      await trainingStatus.startNotifications();
    } catch (error) {
      this.emit({
        type: 'diagnostic',
        message: 'Training Status is not available',
        error,
      });
    }

    try {
      const batteryService = await server.getPrimaryService(BATTERY_SERVICE);
      const batteryLevel = await batteryService.getCharacteristic(BATTERY_LEVEL);
      const value = await batteryLevel.readValue();
      if (value.byteLength > 0) {
        this.emit({ type: 'battery', level: value.getUint8(0) });
      }
      this.cleanups.push(
        listen(batteryLevel, (bytes) => {
          if (bytes.length > 0) {
            this.emit({ type: 'battery', level: bytes[0] });
          }
        }),
      );
      await batteryLevel.startNotifications();
    } catch (error) {
      this.emit({
        type: 'diagnostic',
        message: 'Battery service is not available',
        error,
      });
    }

      return this.info();
    } catch (error) {
      this.active = false;
      const activeDevice = this.device;
      this.release();
      activeDevice?.gatt?.disconnect();
      throw error;
    }
  }

  disconnect(): void {
    if (!this.active) return;
    this.active = false;
    const device = this.device;
    this.release();
    device?.gatt?.disconnect();
  }

  private info(): TelemetryConnectionInfo {
    return {
      deviceId: this.device?.id,
      deviceName:
        this.device?.name || DEVICE_CONFIG.defaultDeviceName,
    };
  }

  private release(): void {
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups = [];
    this.device = undefined;
  }

  private emit(event: TelemetryEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}
