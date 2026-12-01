import { CLI_CONFIG } from '../config/cli.config';

export interface CliOptions {
  /** Only pick a device whose advertised name contains this substring. */
  name?: string;
  /** Scan duration in milliseconds. */
  timeoutMs: number;
  /** Emit one JSON object per live notification. */
  json: boolean;
  /** Append raw packet hex to each live line. */
  raw: boolean;
}

/** Parse command options. The command name itself is handled by the router. */
export function parseOptions(
  args: string[],
  defaultTimeoutMs: number = CLI_CONFIG.defaultScanMs,
): CliOptions {
  const options: CliOptions = {
    timeoutMs: defaultTimeoutMs,
    json: false,
    raw: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    switch (arg) {
      case '--name': {
        const value = args[index + 1];
        if (!value) throw new Error('--name needs a value');
        options.name = value;
        index += 1;
        break;
      }
      case '--timeout': {
        const seconds = Number(args[index + 1]);
        if (!Number.isFinite(seconds) || seconds <= 0) {
          throw new Error('--timeout needs a positive number of seconds');
        }
        options.timeoutMs = seconds * 1000;
        index += 1;
        break;
      }
      case '--json':
        options.json = true;
        break;
      case '--raw':
        options.raw = true;
        break;
      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }

  return options;
}
