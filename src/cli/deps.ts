import type {
  BleConnection,
  BleScanner,
  HeartRateNotifications,
  IndoorBikeDataNotifications,
} from '../ports/ble';
import type { GattExplorer } from '../ports/gatt';

/** Terminal and signal access owned by the Node composition root. */
export interface CliRuntime {
  /** Write one line to stdout; an omitted line writes a blank line. */
  out(line?: string): void;
  /** Write one line to stderr. */
  err(line: string): void;
  /** Epoch milliseconds for live timestamps. */
  now(): number;
  /** Register an interrupt listener; returns a cleanup function. */
  onInterrupt(listener: () => void): () => void;
}

/** Everything a CLI command needs; tests inject fakes for each port. */
export interface CliDeps {
  scanner: BleScanner;
  connection: BleConnection;
  gatt: GattExplorer;
  notifications: IndoorBikeDataNotifications;
  heartRateNotifications: HeartRateNotifications;
  runtime: CliRuntime;
}
