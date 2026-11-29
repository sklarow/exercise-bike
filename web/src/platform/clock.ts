import type { Cancelable, Clock } from '../../../src/ports/clock';

/** Browser implementation of the shared clock port. */
export const browserClock: Clock = {
  now: () => performance.now(),
  every(intervalMs, task): Cancelable {
    const id = window.setInterval(task, intervalMs);
    return {
      cancel: () => window.clearInterval(id),
    };
  },
};
