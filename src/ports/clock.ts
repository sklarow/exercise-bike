/**
 * Time and scheduling ports. Services depend on this contract so tests can
 * advance time deterministically without browser or Node timers.
 */
export interface Cancelable {
  cancel(): void;
}

export interface Clock {
  /** Monotonic milliseconds. */
  now(): number;
  /** Run `task` on a fixed interval until the returned handle is cancelled. */
  every(intervalMs: number, task: () => void): Cancelable;
}
