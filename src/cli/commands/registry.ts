import { dumpCommand } from './dump';
import { hrCommand } from './hr';
import { liveCommand } from './live';
import { scanCommand } from './scan';
import type { CommandDefinition } from './types';

export const COMMANDS: CommandDefinition[] = [
  scanCommand,
  dumpCommand,
  liveCommand,
  hrCommand,
];

export function getCommand(name: string): CommandDefinition | undefined {
  return COMMANDS.find((command) => command.name === name);
}
