import type { Characteristic, Descriptor } from '@stoprocent/noble';

import { CLI_CONFIG } from '../../config/cli.config';
import { errorMessage } from '../../format/error';
import { normalizeUuid } from '../../format/uuid';
import { withTimeout } from '../../platform/async';
import type { AdvertisedDevice } from '../../ports/ble';
import type {
  GattCharacteristicNode,
  GattExplorer,
  GattServiceNode,
  GattTree,
} from '../../ports/gatt';
import { PeripheralRegistry } from './registry';

interface DescriptorState {
  unavailable: boolean;
}

/**
 * Descriptors are not populated by discoverAllServicesAndCharacteristics on
 * macOS, and some stacks do not support descriptor discovery at all. Try once,
 * then stop asking and fall back to whatever is already attached.
 */
async function discoverDescriptors(
  characteristic: Characteristic,
  state: DescriptorState,
): Promise<Descriptor[]> {
  const existing = characteristic.descriptors;
  if (Array.isArray(existing) && existing.length > 0) return existing;
  if (state.unavailable) return [];

  try {
    const discovered = await withTimeout(
      characteristic.discoverDescriptorsAsync(),
      CLI_CONFIG.gattReadTimeoutMs,
      'discover descriptors',
    );
    return Array.isArray(discovered) ? discovered : [];
  } catch {
    state.unavailable = true;
    return [];
  }
}

async function readCharacteristic(
  characteristic: Characteristic,
  uuid: string,
): Promise<Uint8Array | undefined> {
  if (!(characteristic.properties ?? []).includes('read')) return undefined;
  const value = await withTimeout(
    characteristic.readAsync(),
    CLI_CONFIG.gattReadTimeoutMs,
    `read 0x${uuid}`,
  );
  return new Uint8Array(value);
}

/** Noble-backed GATT tree reader; no presentation or console output. */
export class NobleGattReader implements GattExplorer {
  constructor(private readonly registry: PeripheralRegistry) {}

  async discover(device: AdvertisedDevice): Promise<GattTree> {
    const peripheral = this.registry.get(device);
    const { services } =
      await peripheral.discoverAllServicesAndCharacteristicsAsync();
    const descriptorState: DescriptorState = { unavailable: false };
    const nodes: GattServiceNode[] = [];

    for (const service of services) {
      const characteristics: GattCharacteristicNode[] = [];
      for (const characteristic of service.characteristics ?? []) {
        const uuid = normalizeUuid(characteristic.uuid);
        const descriptors = (
          await discoverDescriptors(characteristic, descriptorState)
        ).map((descriptor) => ({ uuid: normalizeUuid(descriptor.uuid) }));

        const node: GattCharacteristicNode = {
          uuid,
          properties: [...(characteristic.properties ?? [])],
          descriptors,
        };

        if ((characteristic.properties ?? []).includes('read')) {
          try {
            node.value = await readCharacteristic(characteristic, uuid);
          } catch (error) {
            node.valueError = errorMessage(error);
          }
        }
        characteristics.push(node);
      }

      nodes.push({
        uuid: normalizeUuid(service.uuid),
        characteristics,
      });
    }

    return {
      deviceName: device.name || device.id,
      services: nodes,
      descriptorDiscoveryUnavailable: descriptorState.unavailable,
    };
  }
}
