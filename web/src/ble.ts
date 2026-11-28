import {
  decodeIndoorBikeData,
  decodeTrainingStatus,
  type IndoorBikeData,
  type TrainingStatus,
} from '../../src/ftms';

const uuid = (short: string): string => `0000${short}-0000-1000-8000-00805f9b34fb`;

const FTMS_SERVICE = uuid('1826');
const INDOOR_BIKE_DATA = uuid('2ad2');
const TRAINING_STATUS = uuid('2ad3');
const BATTERY_SERVICE = uuid('180f');
const BATTERY_LEVEL = uuid('2a19');

export interface BikeConnection {
  deviceId: string;
  deviceName: string;
  close(): void;
}

export interface BikeCallbacks {
  onData: (data: IndoorBikeData, flags: number) => void;
  onTrainingStatus: (status: TrainingStatus) => void;
  onBattery: (level: number) => void;
  onDisconnect: () => void;
}

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

function toBytes(view: DataView): Uint8Array {
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
}

type Cleanup = () => void;

/** Attach a value listener and return a function that removes it. */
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
  return () => characteristic.removeEventListener('characteristicvaluechanged', listener);
}

async function findSavedDevice(savedId: string): Promise<BluetoothDevice | undefined> {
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

/**
 * Connect to the bike. If `savedId` matches a device this origin was already
 * granted, reconnect without the chooser; otherwise open the chooser.
 * Must be called from a user gesture.
 */
export async function connectBike(callbacks: BikeCallbacks, savedId?: string): Promise<BikeConnection> {
  if (!isWebBluetoothSupported()) {
    throw new Error('This browser does not support Web Bluetooth.');
  }

  let device = savedId ? await findSavedDevice(savedId) : undefined;

  if (!device) {
    device = await navigator.bluetooth.requestDevice({
      filters: [
        { namePrefix: 'YESOUL' },
        { namePrefix: 'YS_G1' },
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
  const cleanups: Cleanup[] = [];

  const onDisconnected = (): void => callbacks.onDisconnect();
  device.addEventListener('gattserverdisconnected', onDisconnected);
  cleanups.push(() => device?.removeEventListener('gattserverdisconnected', onDisconnected));

  const ftms = await server.getPrimaryService(FTMS_SERVICE);

  const indoorBikeData = await ftms.getCharacteristic(INDOOR_BIKE_DATA);
  cleanups.push(
    listen(indoorBikeData, (bytes) => {
      try {
        const { flags, data } = decodeIndoorBikeData(bytes);
        callbacks.onData(data, flags);
      } catch (error) {
        console.warn('Indoor Bike Data decode failed', error);
      }
    }),
  );
  await indoorBikeData.startNotifications();

  try {
    const trainingStatus = await ftms.getCharacteristic(TRAINING_STATUS);
    cleanups.push(
      listen(trainingStatus, (bytes) => {
        try {
          callbacks.onTrainingStatus(decodeTrainingStatus(bytes));
        } catch (error) {
          console.warn('Training Status decode failed', error);
        }
      }),
    );
    await trainingStatus.startNotifications();
  } catch (error) {
    console.info('Training Status is not available', error);
  }

  try {
    const batteryService = await server.getPrimaryService(BATTERY_SERVICE);
    const batteryLevel = await batteryService.getCharacteristic(BATTERY_LEVEL);
    const value = await batteryLevel.readValue();
    if (value.byteLength > 0) callbacks.onBattery(value.getUint8(0));
    cleanups.push(
      listen(batteryLevel, (bytes) => {
        if (bytes.length > 0) callbacks.onBattery(bytes[0]);
      }),
    );
    await batteryLevel.startNotifications();
  } catch (error) {
    console.info('Battery service is not available', error);
  }

  return {
    deviceId: device.id,
    deviceName: device.name || 'Yesoul S3',
    close() {
      for (const cleanup of cleanups) cleanup();
      device?.gatt?.disconnect();
    },
  };
}
