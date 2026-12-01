import { CLI_CONFIG } from '../config/cli.config';

export function helpText(): string {
  return `Yesoul S3 BLE telemetry PoC

Usage:
  npm run scan  [--timeout <seconds>]
  npm run dump  [--name <substring>] [--timeout <seconds>]
  npm run live  [--name <substring>] [--timeout <seconds>] [--json] [--raw]

Commands:
  scan   List nearby BLE devices and flag the bike
  dump   Connect and print the full GATT tree plus decoded device info
  live   Stream decoded Indoor Bike Data (0x2AD2) to the terminal

Options:
  --name <substring>   Pick a device whose advertised name contains this
  --timeout <seconds>  Scan duration (default ${CLI_CONFIG.defaultScanMs / 1000})
  --json               Emit one JSON object per notification
  --raw                Append raw packet hex to each line (live only)

Notes:
  - Pedal once to wake the bike; it may stop advertising when idle
  - Force-quit the YESOUL phone app first: the bike accepts one connection
  - The first run triggers a macOS Bluetooth permission prompt`;
}
