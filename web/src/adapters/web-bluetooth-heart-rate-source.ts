import { HEART_RATE_DEVICE_CONFIG } from '../../../src/config/device.config';
import {
  FTMS_PROTOCOL,
  HEART_RATE_PROTOCOL,
} from '../../../src/config/protocol.config';
import { decodeHeartRateMeasurement } from '../../../src/domain/heart-rate/decoder';
import { bodySensorLocationName } from '../../../src/domain/heart-rate/sensor-location';
import type {
  HeartRateConnectionInfo,
  HeartRateEvent,
  HeartRateSource,
} from '../../../src/ports/heart-rate-source';
import { isWebBluetoothSupported } from '../platform/bluetooth-support';
import {
  findSavedDevice,
  gattUuid,
  listen,
  SavedDeviceUnavailableError,
  type Cleanup,
} from './web-bluetooth-utils';

const HR_SERVICE = gattUuid(HEART_RATE_PROTOCOL.serviceUuid16);
const HR_MEASUREMENT = gattUuid(HEART_RATE_PROTOCOL.measurementUuid16);
const BODY_SENSOR_LOCATION = gattUuid(
  HEART_RATE_PROTOCOL.bodySensorLocationUuid16,
);
const BATTERY_SERVICE = gattUuid(FTMS_PROTOCOL.batteryServiceUuid16);
const BATTERY_LEVEL = gattUuid(FTMS_PROTOCOL.batteryLevelUuid16);

/** Web Bluetooth implementation of the independent heart-rate strap source. */
export class WebBluetoothHeartRateSource implements HeartRateSource {
  private readonly listeners = new Set<(event: HeartRateEvent) => void>();
  private device?: BluetoothDevice;
  private cleanups: Cleanup[] = [];
  private active = false;

  constructor(
    private readonly savedDeviceId?: string,
    private readonly forcePair = false,
    private readonly allowChooser = true,
  ) {}

  subscribe(listener: (event: HeartRateEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async connect(): Promise<HeartRateConnectionInfo> {
    if (!isWebBluetoothSupported()) {
      throw new Error('This browser does not support Web Bluetooth.');
    }
    if (this.active) return this.info();

    const savedDevice =
      !this.forcePair && this.savedDeviceId
        ? await findSavedDevice(this.savedDeviceId)
        : undefined;
    if (!savedDevice && !this.allowChooser) {
      throw new SavedDeviceUnavailableError(
        'Saved HR strap is not available yet. Tap Reconnect to choose it.',
      );
    }
    const device =
      savedDevice ??
      (await navigator.bluetooth.requestDevice({
        filters: [
          { services: [HR_SERVICE] },
          ...HEART_RATE_DEVICE_CONFIG.webNamePrefixes.map((namePrefix) => ({
            namePrefix,
          })),
        ],
        // Heart Rate Service must be granted explicitly when matching by name.
        optionalServices: [HR_SERVICE, BATTERY_SERVICE],
      }));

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
        device.removeEventListener('gattserverdisconnected', onDisconnected),
      );

      const heartRate = await server.getPrimaryService(HR_SERVICE);
      const measurement = await heartRate.getCharacteristic(HR_MEASUREMENT);
      this.cleanups.push(
        listen(measurement, (bytes) => {
          try {
            this.emit({
              type: 'sample',
              sample: decodeHeartRateMeasurement(bytes),
            });
          } catch (error) {
            this.emit({
              type: 'diagnostic',
              message: 'Heart Rate Measurement decode failed',
              error,
            });
          }
        }),
      );
      await measurement.startNotifications();

      let sensorLocation: string | undefined;
      try {
        const bodySensor =
          await heartRate.getCharacteristic(BODY_SENSOR_LOCATION);
        const value = await bodySensor.readValue();
        if (value.byteLength > 0) {
          sensorLocation = bodySensorLocationName(value.getUint8(0));
        }
      } catch (error) {
        this.emit({
          type: 'diagnostic',
          message: 'Body Sensor Location is not available',
          error,
        });
      }

      try {
        const batteryService = await server.getPrimaryService(BATTERY_SERVICE);
        const batteryLevel = await batteryService.getCharacteristic(
          BATTERY_LEVEL,
        );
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
          message: 'Strap battery service is not available',
          error,
        });
      }

      return {
        deviceId: device.id,
        deviceName:
          device.name || HEART_RATE_DEVICE_CONFIG.defaultDeviceName,
        sensorLocation,
      };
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

  private info(): HeartRateConnectionInfo {
    return {
      deviceId: this.device?.id,
      deviceName:
        this.device?.name || HEART_RATE_DEVICE_CONFIG.defaultDeviceName,
    };
  }

  private release(): void {
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups = [];
    this.device = undefined;
  }

  private emit(event: HeartRateEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}
