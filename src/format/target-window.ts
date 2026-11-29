import { finite, linearFade } from './numeric';

export interface TargetWindow {
  min: number;
  max: number;
  openMax?: boolean;
}

export type TargetStatus = 'below' | 'on' | 'above';

export function targetStatus(
  value: number,
  target: TargetWindow,
): TargetStatus {
  if (!finite(value)) return 'below';
  if (value < target.min) return 'below';
  if (target.openMax !== true && value > target.max) return 'above';
  return 'on';
}

export function inTargetWindow(value: number, target: TargetWindow): boolean {
  return targetStatus(value, target) === 'on';
}

/** Full credit inside the window, fading linearly to zero after tolerance. */
export function targetCredit(
  value: number,
  target: TargetWindow,
  tolerance: number,
): number {
  const status = targetStatus(value, target);
  if (status === 'on') return 1;
  if (!finite(value)) return 0;
  const distance =
    status === 'below' ? target.min - value : value - target.max;
  return linearFade(distance, tolerance);
}
