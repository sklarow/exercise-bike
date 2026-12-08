import { PROFILE_CONFIG } from '../../config/profile.config';
import {
  clampAge,
  maxHeartRate,
} from '../metrics/heart-rate';
import type { Profile } from './types';

interface DateParts {
  year: number;
  month: number;
  day: number;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** Strict calendar date in YYYY-MM-DD form. */
export function parseDateOfBirth(value: string): DateParts | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return undefined;
  if (day < 1 || day > daysInMonth(year, month)) return undefined;
  return { year, month, day };
}

export function isValidDateOfBirth(value: string | undefined): boolean {
  return value === undefined || parseDateOfBirth(value) !== undefined;
}

export function formatDateParts(parts: DateParts): string {
  return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

export function datePartsFromKey(dateKey: string): DateParts | undefined {
  return parseDateOfBirth(dateKey);
}

/** Today minus whole years, keeping the same month/day where possible. */
export function estimateDateOfBirth(age: number, todayKey: string): string | undefined {
  const today = datePartsFromKey(todayKey);
  if (!today) return undefined;
  const safeAge = clampAge(age);
  const year = today.year - safeAge;
  const day = Math.min(today.day, daysInMonth(year, today.month));
  return formatDateParts({ year, month: today.month, day });
}

/** Calendar age. Returns undefined for invalid or future birth dates. */
export function ageFromDateOfBirth(
  dateOfBirth: string | undefined,
  todayKey: string,
): number | undefined {
  if (dateOfBirth === undefined) return undefined;
  const birth = parseDateOfBirth(dateOfBirth);
  const today = datePartsFromKey(todayKey);
  if (!birth || !today) return undefined;
  if (
    birth.year > today.year ||
    (birth.year === today.year && birth.month > today.month) ||
    (birth.year === today.year &&
      birth.month === today.month &&
      birth.day > today.day)
  ) {
    return undefined;
  }
  let age = today.year - birth.year;
  if (
    today.month < birth.month ||
    (today.month === birth.month && today.day < birth.day)
  ) {
    age -= 1;
  }
  return Math.max(0, age);
}

/** Clamped age used everywhere in the UI and scoring. */
export function resolveAge(profile: Profile, todayKey: string): number {
  return clampAge(
    ageFromDateOfBirth(profile.dateOfBirth, todayKey) ??
      PROFILE_CONFIG.defaultAge,
  );
}

/** Optional override wins when valid; otherwise 220 - age. */
export function resolveMaxHeartRate(profile: Profile, todayKey: string): number {
  const override = profile.maxHeartRateOverride;
  if (
    override !== undefined &&
    Number.isFinite(override) &&
    override >= PROFILE_CONFIG.maxHeartRateOverride.min &&
    override <= PROFILE_CONFIG.maxHeartRateOverride.max
  ) {
    return Math.round(override);
  }
  return maxHeartRate(resolveAge(profile, todayKey));
}
