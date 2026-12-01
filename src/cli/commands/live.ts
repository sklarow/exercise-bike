import { decodeIndoorBikeData } from '../../domain/telemetry/decoder';
import { mergeBikeState } from '../../domain/telemetry/merge';
import type { BikeState } from '../../domain/telemetry/types';
import { formatBikeState } from '../../format/bike-state';
import { errorMessage } from '../../format/error';
import type {
  AdvertisedDevice,
  IndoorBikeDataSubscription,
} from '../../ports/ble';
import type { CliDeps } from '../deps';
import type { CliOptions } from '../options';
import {
  presentDecodeFailure,
  presentLiveJson,
  presentLiveLine,
  presentStopped,
} from '../presenters/live';
import { findBike } from './find-device';
import type { CommandDefinition } from './types';

export const liveCommand: CommandDefinition = {
  name: 'live',
  async run(options, deps) {
    const device = await findBike(options, deps);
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
  let state: BikeState | undefined;
  let notifications = 0;
  let failures = 0;

  const subscription = await deps.notifications.subscribe(
    device,
    (packet) => {
      notifications += 1;
      const now = deps.runtime.now();
      try {
        const { flags, data } = decodeIndoorBikeData(packet);
        state = mergeBikeState(state, data);
        deps.runtime.out(
          options.json
            ? presentLiveJson(now, flags, state, packet)
            : presentLiveLine(now, state, options.raw ? packet : undefined),
        );
      } catch (error) {
        failures += 1;
        deps.runtime.err(
          presentDecodeFailure(now, errorMessage(error), packet),
        );
      }
    },
  );

  deps.runtime.out('Subscribed to Indoor Bike Data (0x2AD2).');
  deps.runtime.out(
    'Start pedaling - the bike may only send notifications once it is moving.',
  );
  deps.runtime.out('Press Ctrl-C to stop.');
  deps.runtime.out('');

  const stopReason = await waitForStop(deps, subscription);
  await subscription.unsubscribe();

  deps.runtime.out('');
  deps.runtime.out(
    presentStopped(stopReason, notifications, failures),
  );
  if (state) deps.runtime.out(`Final: ${formatBikeState(state)}`);
}

function waitForStop(
  deps: CliDeps,
  subscription: IndoorBikeDataSubscription,
): Promise<'sigint' | 'disconnect'> {
  return new Promise((resolve) => {
    let settled = false;
    let offInterrupt = (): void => {};
    let offDisconnect = (): void => {};

    const finish = (reason: 'sigint' | 'disconnect'): void => {
      if (settled) return;
      settled = true;
      offInterrupt();
      offDisconnect();
      resolve(reason);
    };

    offInterrupt = deps.runtime.onInterrupt(() => finish('sigint'));
    offDisconnect = subscription.onDisconnect(() => finish('disconnect'));
  });
}
