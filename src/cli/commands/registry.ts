import { dumpCommand } from './dump';
import { liveCommand } from './live';
import { scanCommand } from './scan';
import type { CommandDefinition } from './types';

export const COMMANDS: CommandDefinition[] = [
  scanCommand,
  dumpCommand,
  liveCommand,
];

export function getCommand(name: string): CommandDefinition | undefined {
  return COMMANDS.find((command) => command.name === name);
}
