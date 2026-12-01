import { pickBike } from '../../services/device-ranking';
import { CLI_CONFIG } from '../../config/cli.config';
import { FTMS_PROTOCOL } from '../../config/protocol.config';
import type { AdvertisedDevice } from '../../ports/ble';
import type { CliDeps } from '../deps';
import type { CliOptions } from '../options';
import {
  foundLine,
  multipleFtmsError,
  noBikeError,
  noDevicesError,
  noNameMatchLine,
  onlyFtmsLine,
  scanningLine,
} from '../presenters/scan';

/**
 * Scan and pick a bike. macOS never reports advertised service UUIDs, so
 * "advertises FTMS" cannot be scored from the first scan; fall back to a
 * service-filtered scan and let CoreBluetooth do the matching.
 */
export async function findBike(
  options: CliOptions,
  deps: CliDeps,
): Promise<AdvertisedDevice> {
  deps.runtime.out(scanningLine(options.timeoutMs));
  const seen = await deps.scanner.scan(options.timeoutMs);
  const named = pickBike(seen, options.name);
  if (named) {
    deps.runtime.out(foundLine(named));
    return named;
  }

  if (!options.name) {
    deps.runtime.out(noNameMatchLine());
    const ftmsDevices = await deps.scanner.scan(
      CLI_CONFIG.ftmsFallbackScanMs,
      [FTMS_PROTOCOL.serviceUuid16],
    );
    if (ftmsDevices.length === 1) {
      deps.runtime.out(onlyFtmsLine(ftmsDevices[0]));
      return ftmsDevices[0];
    }
    if (ftmsDevices.length > 1) throw multipleFtmsError(ftmsDevices);
  }

  if (seen.length === 0) throw noDevicesError();
  throw noBikeError();
}
