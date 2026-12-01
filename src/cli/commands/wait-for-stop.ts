import type { BleNotificationSubscription } from '../../ports/ble';
import type { CliDeps } from '../deps';

/** Resolve on SIGINT or a device disconnect, cleaning up both listeners. */
export function waitForStop(
  deps: CliDeps,
  subscription: Pick<BleNotificationSubscription, 'onDisconnect'>,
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
