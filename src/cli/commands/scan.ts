import { presentScan, scanningLine } from '../presenters/scan';
import type { CommandDefinition } from './types';

export const scanCommand: CommandDefinition = {
  name: 'scan',
  async run(options, deps) {
    deps.runtime.out(scanningLine(options.timeoutMs));
    const devices = await deps.scanner.scan(options.timeoutMs);
    for (const line of presentScan(devices)) deps.runtime.out(line);
  },
};
