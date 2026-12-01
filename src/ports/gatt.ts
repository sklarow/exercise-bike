/**
 * GATT exploration port. The adapter returns a plain tree with raw values;
 * names and decoded descriptions belong to CLI presenters.
 */
import type { AdvertisedDevice } from './ble';

export interface GattDescriptorNode {
  /** Normalized UUID. */
  uuid: string;
}

export interface GattCharacteristicNode {
  /** Normalized UUID. */
  uuid: string;
  /** GATT properties such as read, write, notify. */
  properties: string[];
  descriptors: GattDescriptorNode[];
  /** Raw value when the characteristic is readable and the read succeeded. */
  value?: Uint8Array;
  /** Read failure message, rendered in place of the value. */
  valueError?: string;
}

export interface GattServiceNode {
  /** Normalized UUID. */
  uuid: string;
  characteristics: GattCharacteristicNode[];
}

export interface GattTree {
  deviceName: string;
  services: GattServiceNode[];
  /** True when descriptor discovery is unsupported on this platform. */
  descriptorDiscoveryUnavailable: boolean;
}

export interface GattExplorer {
  discover(device: AdvertisedDevice): Promise<GattTree>;
}
