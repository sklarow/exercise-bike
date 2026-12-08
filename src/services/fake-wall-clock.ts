import type { WallClock } from '../ports/wall-clock';

/** Deterministic wall clock using UTC date keys for tests. */
export class FakeWallClock implements WallClock {
  private current: number;

  constructor(nowEpochMs = Date.UTC(2026, 0, 1, 12)) {
    this.current = nowEpochMs;
  }

  nowEpochMs(): number {
    return this.current;
  }

  localDateKey(epochMs: number): string {
    return new Date(epochMs).toISOString().slice(0, 10);
  }

  setNow(epochMs: number): void {
    this.current = epochMs;
  }

  advance(ms: number): void {
    if (ms >= 0) this.current += ms;
  }
}
