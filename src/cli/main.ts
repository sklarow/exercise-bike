import { NobleConnection } from '../adapters/noble/noble-connection';
import { NobleGattReader } from '../adapters/noble/gatt-reader';
import { NobleScanner } from '../adapters/noble/noble-scanner';
import { PeripheralRegistry } from '../adapters/noble/registry';
import { errorMessage } from '../format/error';
import type { CliDeps } from './deps';
import { execute } from './execute';
import { createNodeRuntime } from './runtime';

/** Node composition root: wire noble adapters and the terminal runtime. */
export function createCliDeps(): CliDeps {
  const registry = new PeripheralRegistry();
  const connection = new NobleConnection(registry);
  return {
    scanner: new NobleScanner(registry),
    connection,
    gatt: new NobleGattReader(registry),
    notifications: connection,
    heartRateNotifications: connection,
    runtime: createNodeRuntime(),
  };
}

/** Set the exit code, flush stdout, then exit. */
export function flushAndExit(code: number): void {
  process.exitCode = code;
  process.stdout.write('', () => process.exit(code));
}

export function runMain(): void {
  execute(process.argv.slice(2), createCliDeps())
    .then(() => flushAndExit(0))
    .catch((error: unknown) => {
      console.error(`\nError: ${errorMessage(error)}`);
      flushAndExit(1);
    });
}
