import {
  targetStatus,
  type TargetStatus,
} from './target-window';

export type RangeStatus = TargetStatus;

export function compareRange(
  value: number,
  min: number,
  max: number,
  openMax = false,
): RangeStatus {
  return targetStatus(value, { min, max, openMax });
}
