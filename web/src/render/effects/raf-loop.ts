/** One requestAnimationFrame loop with start/stop semantics. */

export interface RafLoop {
  readonly running: boolean;
  start(): void;
  stop(): void;
}

/**
 * Run `frame` every animation frame until stopped. Returning `false` from a
 * frame stops the loop after that frame (used by one-shot effects).
 */
export function createRafLoop(
  frame: (nowMs: number) => boolean | void,
): RafLoop {
  let handle = 0;
  let running = false;

  const tick = (nowMs: number): void => {
    if (!running) return;
    const keepGoing = frame(nowMs);
    if (running && keepGoing !== false) {
      handle = requestAnimationFrame(tick);
      return;
    }
    running = false;
    handle = 0;
  };

  return {
    get running() {
      return running;
    },
    start() {
      if (running) return;
      running = true;
      handle = requestAnimationFrame(tick);
    },
    stop() {
      running = false;
      if (handle) cancelAnimationFrame(handle);
      handle = 0;
    },
  };
}
