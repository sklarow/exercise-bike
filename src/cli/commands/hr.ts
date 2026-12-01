import { decodeHeartRateMeasurement } from '../../domain/heart-rate/decoder';
import { errorMessage } from '../../format/error';
import type { AdvertisedDevice } from '../../ports/ble';
import type { CliDeps } from '../deps';
import type { CliOptions } from '../options';
import {
  presentHeartRateJson,
  presentHeartRateLine,
  presentHeartRateStopped,
} from '../presenters/heart-rate';
import { presentDecodeFailure } from '../presenters/live';
import { findHeartRateStrap } from './find-heart-rate-strap';
import type { CommandDefinition } from './types';
import { waitForStop } from './wait-for-stop';

export const hrCommand: CommandDefinition = {
  name: 'hr',
  async run(options, deps) {
    const device = await findHeartRateStrap(options, deps);
    deps.runtime.out('Connecting...');
    await deps.connection.connect(device);
    try {
      await stream(device, options, deps);
    } finally {
      await deps.connection.disconnect(device);
    }
  },
};

async function stream(
  device: AdvertisedDevice,
  options: CliOptions,
  deps: CliDeps,
): Promise<void> {
  let samples = 0;
  let failures = 0;
  let lastBpm: number | undefined;

  const subscription = await deps.heartRateNotifications.subscribeHeartRate(
    device,
    (packet) => {
      samples += 1;
      const now = deps.runtime.now();
      try {
        const sample = decodeHeartRateMeasurement(packet);
        lastBpm = sample.bpm;
        deps.runtime.out(
          options.json
            ? presentHeartRateJson(now, sample, packet)
            : presentHeartRateLine(
                now,
                sample,
                options.raw ? packet : undefined,
              ),
        );
      } catch (error) {
        failures += 1;
        deps.runtime.err(
          presentDecodeFailure(now, errorMessage(error), packet),
        );
      }
    },
  );

  deps.runtime.out('Subscribed to Heart Rate Measurement (0x2A37).');
  deps.runtime.out(
    'Wear the strap against your chest and close any other app using it.',
  );
  deps.runtime.out('Press Ctrl-C to stop.');
  deps.runtime.out('');

  const stopReason = await waitForStop(deps, subscription);
  await subscription.unsubscribe();

  deps.runtime.out('');
  deps.runtime.out(
    presentHeartRateStopped(stopReason, samples, failures),
  );
  if (lastBpm !== undefined) {
    deps.runtime.out(`Final: ${lastBpm} bpm`);
  }
}
