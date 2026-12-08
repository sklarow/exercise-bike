/** Wall-clock time and local calendar-day keys, independent of monotonic Clock. */
export interface WallClock {
  nowEpochMs(): number;
  localDateKey(epochMs: number): string;
}
