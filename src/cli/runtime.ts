import type { CliRuntime } from './deps';

/** Node terminal and SIGINT implementation of the CLI runtime port. */
export function createNodeRuntime(): CliRuntime {
  return {
    out: (line = '') => {
      console.log(line);
    },
    err: (line) => {
      console.error(line);
    },
    now: () => Date.now(),
    onInterrupt: (listener) => {
      const handler = (): void => listener();
      process.once('SIGINT', handler);
      return () => process.removeListener('SIGINT', handler);
    },
  };
}
