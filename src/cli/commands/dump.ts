import { presentGattTree } from '../presenters/gatt';
import { findBike } from './find-device';
import type { CommandDefinition } from './types';

export const dumpCommand: CommandDefinition = {
  name: 'dump',
  async run(options, deps) {
    const device = await findBike(options, deps);
    deps.runtime.out('Connecting...');
    await deps.connection.connect(device);
    try {
      const tree = await deps.gatt.discover(device);
      for (const line of presentGattTree(tree)) deps.runtime.out(line);
    } finally {
      await deps.connection.disconnect(device);
    }
  },
};
