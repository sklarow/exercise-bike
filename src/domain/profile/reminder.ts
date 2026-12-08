import {
  MILLISECONDS_PER_DAY,
  PROFILE_CONFIG,
} from '../../config/profile.config';
import type { Profile } from './types';

/** Missing weight or a stale update both count as due. */
export function isWeightReminderDue(
  profile: Profile,
  nowEpochMs: number,
): boolean {
  if (profile.weightKg === undefined) return true;
  const last = profile.lastWeightUpdatedAtEpochMs;
  if (last === undefined || !Number.isFinite(last)) return true;
  const snoozedUntil = profile.weightReminderSnoozedUntilEpochMs;
  if (
    snoozedUntil !== undefined &&
    Number.isFinite(snoozedUntil) &&
    nowEpochMs < snoozedUntil
  ) {
    return false;
  }
  return nowEpochMs - last >= PROFILE_CONFIG.weightReminderDays * MILLISECONDS_PER_DAY;
}

export function nextWeightSnoozeUntil(nowEpochMs: number): number {
  return nowEpochMs + PROFILE_CONFIG.weightSnoozeDays * MILLISECONDS_PER_DAY;
}
