import type { WallClock } from '../../../src/ports/wall-clock';

function localDateKey(epochMs: number): string {
  const date = new Date(epochMs);
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(
    date.getMonth() + 1,
  ).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Browser wall clock; local date keys follow the device timezone. */
export const browserWallClock: WallClock = {
  nowEpochMs: () => Date.now(),
  localDateKey,
};
