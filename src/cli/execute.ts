import { getCommand } from './commands/registry';
import type { CliDeps } from './deps';
import { helpText } from './help';
import { parseOptions } from './options';

/**
 * Parse argv, resolve the command, and run it. Pure of process concerns so
 * tests can exercise routing with fake ports and a fake runtime.
 */
export async function execute(
  argv: string[],
  deps: CliDeps,
): Promise<void> {
  const [command = 'help', ...args] = argv;

  if (command === 'help' || command === '--help' || command === '-h') {
    deps.runtime.out(helpText());
    return;
  }

  const options = parseOptions(args);
  const definition = getCommand(command);

  // Match the original order: every non-help invocation prepares Bluetooth,
  // including an unknown command, before it reports the bad command name.
  await deps.scanner.ensureReady();

  if (!definition) {
    deps.runtime.out(helpText());
    throw new Error(`Unknown command: ${command}`);
  }

  await definition.run(options, deps);
}
