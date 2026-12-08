import { MOVE_POINTS_CONFIG } from '../../../../src/config/move-points.config';
import {
  addDaysToDateKey,
  type DashboardSummary,
  type DaySummary,
} from '../../../../src/domain/dashboard/summary';
import { isWeightReminderDue } from '../../../../src/domain/profile/reminder';
import { initialsForName } from '../../../../src/domain/profile/schema';
import type { Profile, WorkoutRecord } from '../../../../src/domain/profile/types';
import { formatDuration } from '../../../../src/format/duration';

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface DateParts {
  year: number;
  month: number;
  day: number;
}

function dateParts(dateKey: string): DateParts | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return undefined;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

export function formatMovePoints(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function formatActiveTime(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe < 60) return `${safe}s`;
  const minutes = Math.floor(safe / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${hours}h` : `${hours}h ${remainder}m`;
}

export function dateLabel(dateKey: string, todayKey?: string): string {
  if (todayKey !== undefined) {
    if (dateKey === todayKey) return 'Today';
    if (dateKey === addDaysToDateKey(todayKey, -1)) return 'Yesterday';
  }
  const parts = dateParts(dateKey);
  return parts ? `${MONTHS[parts.month - 1]} ${parts.day}` : dateKey;
}

export function longDateLabel(dateKey: string): string {
  const parts = dateParts(dateKey);
  if (!parts) return dateKey;
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return `${WEEKDAYS[date.getUTCDay()]}, ${MONTHS[parts.month - 1]} ${parts.day}`;
}

export function formatClock(epochMs: number): string {
  const date = new Date(epochMs);
  const hour = date.getHours();
  const minute = String(date.getMinutes()).padStart(2, '0');
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:${minute} ${suffix}`;
}

export interface TodayRingModel {
  points: number;
  goal: number;
  percent: number;
  dashOffset: number;
  overflow: number;
  ariaNow: number;
  valueText: string;
  reached: boolean;
}

export function todayRingModel(
  points: number,
  goal = MOVE_POINTS_CONFIG.dailyGoal,
): TodayRingModel {
  const safePoints = Number.isFinite(points) ? Math.max(0, points) : 0;
  const safeGoal = goal > 0 ? goal : MOVE_POINTS_CONFIG.dailyGoal;
  const percent = Math.min(100, (safePoints / safeGoal) * 100);
  return {
    points: safePoints,
    goal: safeGoal,
    percent,
    dashOffset: 100 - percent,
    overflow: Math.max(0, safePoints - safeGoal),
    ariaNow: Math.round(Math.min(safePoints, safeGoal)),
    valueText: `${formatMovePoints(safePoints)} of ${safeGoal} Move Points`,
    reached: safePoints >= safeGoal,
  };
}

export interface ChartDayModel extends DaySummary {
  label: string;
  shortLabel: string;
  isToday: boolean;
  heightPercent: number;
  ariaLabel: string;
}

export interface ChartModel {
  days: ChartDayModel[];
  goalPercent: number;
  yMax: number;
  average: number;
  best?: ChartDayModel;
}

export function chartModel(
  days: readonly DaySummary[],
  todayKey: string,
  goal = MOVE_POINTS_CONFIG.dailyGoal,
): ChartModel {
  const safeGoal = goal > 0 ? goal : MOVE_POINTS_CONFIG.dailyGoal;
  const maxPoints = Math.max(
    safeGoal,
    ...days.map((day) => day.points),
    1,
  );
  const models = days.map((day) => ({
    ...day,
    label: longDateLabel(day.dateKey),
    shortLabel: dateLabel(day.dateKey, todayKey),
    isToday: day.dateKey === todayKey,
    heightPercent: (day.points / maxPoints) * 100,
    ariaLabel: `${longDateLabel(day.dateKey)}: ${formatMovePoints(day.points)} of ${safeGoal} Move Points`,
  }));
  const total = days.reduce((sum, day) => sum + day.points, 0);
  return {
    days: models,
    goalPercent: (safeGoal / maxPoints) * 100,
    yMax: maxPoints,
    average: days.length > 0 ? total / days.length : 0,
    ...(models.length > 0
      ? {
          best: models.reduce((best, day) =>
            day.points > best.points ? day : best,
          ),
        }
      : {}),
  };
}

export function dayDetailModel(day: DaySummary): string {
  const rides = day.workouts === 1 ? '1 workout' : `${day.workouts} workouts`;
  return `${formatMovePoints(day.points)} pts · ${formatActiveTime(day.activeSeconds)} · ${rides}`;
}

export interface KpiModel {
  streak: string;
  points: string;
  active: string;
  rides: string;
}

export function kpiModel(summary: DashboardSummary): KpiModel {
  return {
    streak: `${summary.streakDays} ${summary.streakDays === 1 ? 'day' : 'days'}`,
    points: `${formatMovePoints(summary.points30)} pts`,
    active: formatActiveTime(summary.activeSeconds30),
    rides: String(summary.rides30),
  };
}

export interface RecentWorkoutModel {
  id: string;
  dateLabel: string;
  timeLabel: string;
  name: string;
  points: string;
  duration: string;
  meta: string;
  stoppedEarly: boolean;
}

export function recentWorkoutModels(
  records: readonly WorkoutRecord[],
  todayKey: string,
): RecentWorkoutModel[] {
  return records.map((record) => {
    const watts =
      record.avgWatts === undefined
        ? '—'
        : String(Math.round(record.avgWatts));
    const bpm =
      record.avgBpm === undefined ? '—' : String(Math.round(record.avgBpm));
    return {
      id: record.id,
      dateLabel: dateLabel(record.localDateKey, todayKey),
      timeLabel: formatClock(record.startedAtEpochMs),
      name: record.programName ?? 'Free ride',
      points: `${formatMovePoints(record.pointsEarned)} pts`,
      duration: formatDuration(record.durationSeconds),
      meta: `${watts} W · ${bpm} bpm`,
      stoppedEarly: record.endedReason === 'stopped',
    };
  });
}

export interface WeightReminderModel {
  due: boolean;
  detail: string;
}

export function weightReminderModel(
  profile: Profile,
  nowEpochMs: number,
): WeightReminderModel {
  if (profile.weightKg === undefined) {
    return { due: true, detail: 'Add your weight for better calibration.' };
  }
  const last = profile.lastWeightUpdatedAtEpochMs;
  if (last === undefined) {
    return { due: true, detail: 'Add your weight for better calibration.' };
  }
  const days = Math.max(
    0,
    Math.floor((nowEpochMs - last) / 86_400_000),
  );
  return {
    due: isWeightReminderDue(profile, nowEpochMs),
    detail: `Last updated ${days} ${days === 1 ? 'day' : 'days'} ago.`,
  };
}

export function profileInitials(name: string): string {
  return initialsForName(name);
}

export function vibeClass(theme: Profile['vibeTheme']): string {
  return `vibe-${theme}`;
}
