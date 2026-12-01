import type { CliDeps } from '../deps';
import type { CliOptions } from '../options';

export interface CommandDefinition {
  name: string;
  run(options: CliOptions, deps: CliDeps): Promise<void>;
}
