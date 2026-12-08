import type { WorkoutRecord } from '../profile/types';

export interface DaySummary {
  dateKey: string;
  points: number;
  activeSeconds: number;
  workouts: number;
}

export interface LiveMove {
  dateKey: string;
  points: number;
  activeSeconds: number;
}

export interface DashboardSummary {
  todayKey: string;
  today: DaySummary;
  days: DaySummary[];
  streakDays: number;
  points30: number;
  activeSeconds30: number;
  rides30: number;
}

export function addDaysToDateKey(dateKey: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey;
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function dayKeysEndingAt(todayKey: string, count: number): string[] {
  const safeCount = Math.max(1, Math.floor(count));
  return Array.from({ length: safeCount }, (_, index) =>
    addDaysToDateKey(todayKey, index - safeCount + 1),
  );
}

function isActiveRecord(record: WorkoutRecord): boolean {
  return record.durationSeconds > 0;
}

export function summarizeDay(
  records: readonly WorkoutRecord[],
  dateKey: string,
): DaySummary {
  const day = records.filter(
    (record) => record.localDateKey === dateKey && isActiveRecord(record),
  );
  return {
    dateKey,
    points: day.reduce((total, record) => total + record.pointsEarned, 0),
    activeSeconds: day.reduce(
      (total, record) => total + record.durationSeconds,
      0,
    ),
    workouts: day.length,
  };
}

export function summarizeDays(
  records: readonly WorkoutRecord[],
  todayKey: string,
  count = 30,
): DaySummary[] {
  return dayKeysEndingAt(todayKey, count).map((dateKey) =>
    summarizeDay(records, dateKey),
  );
}

export function activeStreak(
  records: readonly WorkoutRecord[],
  todayKey: string,
  liveToday = false,
): number {
  const active = new Set(
    records
      .filter(isActiveRecord)
      .map((record) => record.localDateKey),
  );
  if (liveToday) active.add(todayKey);
  let cursor = active.has(todayKey)
    ? todayKey
    : addDaysToDateKey(todayKey, -1);
  let streak = 0;
  while (active.has(cursor)) {
    streak += 1;
    cursor = addDaysToDateKey(cursor, -1);
  }
  return streak;
}

export function recentWorkouts(
  records: readonly WorkoutRecord[],
  limit = 10,
): WorkoutRecord[] {
  return [...records]
    .sort((a, b) => b.endedAtEpochMs - a.endedAtEpochMs)
    .slice(0, Math.max(0, limit));
}

export function buildDashboardSummary(
  records: readonly WorkoutRecord[],
  todayKey: string,
  live?: LiveMove,
): DashboardSummary {
  const days = summarizeDays(records, todayKey, 30);
  const today = days[days.length - 1];
  const liveToday =
    live !== undefined &&
    live.dateKey === todayKey &&
    (live.points > 0 || live.activeSeconds > 0);
  if (liveToday) {
    today.points += live.points;
    today.activeSeconds += live.activeSeconds;
  }
  return {
    todayKey,
    today,
    days,
    streakDays: activeStreak(records, todayKey, liveToday),
    points30: days.reduce((total, day) => total + day.points, 0),
    activeSeconds30: days.reduce(
      (total, day) => total + day.activeSeconds,
      0,
    ),
    rides30: records.filter(
      (record) =>
        isActiveRecord(record) &&
        days.some((day) => day.dateKey === record.localDateKey),
    ).length,
  };
}
