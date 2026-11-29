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

const uuid = (short: string): string =>
  `0000${short}-${FTMS_PROTOCOL.baseUuidSuffix}`;

const FTMS_SERVICE = uuid(FTMS_PROTOCOL.serviceUuid16);
const INDOOR_BIKE_DATA = uuid(FTMS_PROTOCOL.indoorBikeDataUuid16);
const TRAINING_STATUS = uuid(FTMS_PROTOCOL.trainingStatusUuid16);
const BATTERY_SERVICE = uuid(FTMS_PROTOCOL.batteryServiceUuid16);
const BATTERY_LEVEL = uuid(FTMS_PROTOCOL.batteryLevelUuid16);

type Cleanup = () => void;

function toBytes(view: DataView): Uint8Array {
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
}

function listen(
  characteristic: BluetoothRemoteGATTCharacteristic,
  handler: (bytes: Uint8Array) => void,
): Cleanup {
  const listener: EventListener = (event) => {
    const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
    if (!value) return;
    handler(toBytes(value));
  };
  characteristic.addEventListener('characteristicvaluechanged', listener);
  return () =>
    characteristic.removeEventListener(
      'characteristicvaluechanged',
      listener,
    );
}

async function findSavedDevice(
  savedId: string,
): Promise<BluetoothDevice | undefined> {
  const bluetooth = navigator.bluetooth as Bluetooth & {
    getDevices?: () => Promise<BluetoothDevice[]>;
  };
  if (typeof bluetooth.getDevices !== 'function') return undefined;
  try {
    const devices = await bluetooth.getDevices();
    return devices.find((device) => device.id === savedId);
  } catch {
    return undefined;
  }
}

/** Web Bluetooth implementation of the normalized telemetry source port. */
export class WebBluetoothTelemetrySource implements TelemetrySource {
  private readonly listeners = new Set<(event: TelemetryEvent) => void>();
  private device?: BluetoothDevice;
  private cleanups: Cleanup[] = [];
  private active = false;

  constructor(private readonly savedDeviceId?: string) {}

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

    let device = this.savedDeviceId
      ? await findSavedDevice(this.savedDeviceId)
      : undefined;

    if (!device) {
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
