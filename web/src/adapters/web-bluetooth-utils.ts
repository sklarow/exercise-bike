/** Small Web Bluetooth/GATT helpers shared by the bike and strap adapters. */
import { FTMS_PROTOCOL } from '../../../src/config/protocol.config';

export type Cleanup = () => void;

/** Raised when a saved device cannot be found and a chooser is not allowed. */
export class SavedDeviceUnavailableError extends Error {
  constructor(message = 'Saved device is not available.') {
    super(message);
    this.name = 'SavedDeviceUnavailableError';
  }
}

export function gattUuid(short: string): string {
  return `0000${short}-${FTMS_PROTOCOL.baseUuidSuffix}`;
}

export function toBytes(view: DataView): Uint8Array {
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
}

export function listen(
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

export async function findSavedDevice(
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
