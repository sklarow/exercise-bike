import { CLI_CONFIG } from '../../config/cli.config';
import { HEART_RATE_PROTOCOL } from '../../config/protocol.config';
import type { AdvertisedDevice } from '../../ports/ble';
import { pickHeartRateStrap } from '../../services/device-ranking';
import type { CliDeps } from '../deps';
import type { CliOptions } from '../options';
import {
  foundHeartRateStrapLine,
  heartRateFallbackLine,
  multipleHeartRateError,
  noHeartRateDevicesError,
  noHeartRateStrapError,
  onlyHeartRateLine,
  scanningLine,
} from '../presenters/scan';

/**
 * Scan and pick a heart-rate strap. macOS hides advertised service UUIDs, so
 * retry with a Heart Rate (0x180D) service filter when no name matches.
 */
export async function findHeartRateStrap(
  options: CliOptions,
  deps: CliDeps,
): Promise<AdvertisedDevice> {
  deps.runtime.out(scanningLine(options.timeoutMs));
  const seen = await deps.scanner.scan(options.timeoutMs);
  const named = pickHeartRateStrap(seen, options.name);
  if (named) {
    deps.runtime.out(foundHeartRateStrapLine(named));
    return named;
  }

  if (!options.name) {
    deps.runtime.out(heartRateFallbackLine());
    const straps = await deps.scanner.scan(
      CLI_CONFIG.heartRateFallbackScanMs,
      [HEART_RATE_PROTOCOL.serviceUuid16],
    );
    if (straps.length === 1) {
      deps.runtime.out(onlyHeartRateLine(straps[0]));
      return straps[0];
    }
    if (straps.length > 1) throw multipleHeartRateError(straps);
  }

  if (seen.length === 0) throw noHeartRateDevicesError();
  throw noHeartRateStrapError();
}
