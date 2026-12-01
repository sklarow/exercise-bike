import {
  distanceResistanceBand,
  isDistancePhase,
  isDistanceProgram,
  programLength,
  resistanceBand,
  type WorkoutPhase,
  type WorkoutProgram,
} from '../../../src/domain/workout';
import { formatDuration } from '../../../src/format/duration';
import type { ViewState } from './types';
import { UI_CONFIG } from '../config/ui.config';

export function integer(value: number | undefined): string {
  return value === undefined ? '—' : String(Math.round(value));
}

export function oneDecimal(value: number | undefined): string {
  return value === undefined ? '—' : value.toFixed(1);
}


/** Program distance is the only distance shown while a distance program is active. */
export function displayedDistance(state: ViewState): number | undefined {
  const program = state.program;
  if (program && program.status !== 'idle' && isDistanceProgram(program.program)) {
    return program.progress;
  }
  return state.bike?.totalDistance;
}

export function formatDistance(
  meters: number | undefined,
): { value: string; unit: string } {
  if (meters === undefined) return { value: '—', unit: 'm' };
  if (meters >= UI_CONFIG.metersPerKilometer) {
    return {
      value: (meters / UI_CONFIG.metersPerKilometer).toFixed(
        UI_CONFIG.kilometersDecimals,
      ),
      unit: 'km',
    };
  }
  return { value: String(Math.round(meters)), unit: 'm' };
}

export function compactDistance(meters: number): string {
  const safe = Math.max(0, meters);
  if (safe >= UI_CONFIG.metersPerKilometer) {
    return `${Number(
      (safe / UI_CONFIG.metersPerKilometer).toFixed(
        UI_CONFIG.kilometersDecimals,
      ),
    )} km`;
  }
  return `${Math.round(safe)} m`;
}

export function programLengthLabel(program: WorkoutProgram): string {
  return isDistanceProgram(program)
    ? compactDistance(programLength(program))
    : formatDuration(programLength(program));
}

export function formatProgramAmount(
  program: WorkoutProgram,
  value: number,
): { value: string; unit?: string } {
  const safe = Math.ceil(Math.max(0, value));
  if (!isDistanceProgram(program)) {
    return { value: formatDuration(safe) };
  }
  if (safe >= UI_CONFIG.metersPerKilometer) {
    return {
      value: String(
        Number(
          (safe / UI_CONFIG.metersPerKilometer).toFixed(
            UI_CONFIG.kilometersDecimals,
          ),
        ),
      ),
      unit: 'km',
    };
  }
  return { value: String(safe), unit: 'm' };
}

export function formatProgramValue(
  program: WorkoutProgram,
  value: number,
): string {
  const amount = formatProgramAmount(program, value);
  return amount.unit ? `${amount.value} ${amount.unit}` : amount.value;
}

export function formatProgramRange(
  program: WorkoutProgram,
  start: number,
  end: number,
): string {
  if (!isDistanceProgram(program)) {
    return `${formatDuration(start)}–${formatDuration(end)}`;
  }
  if (end < UI_CONFIG.metersPerKilometer) {
    return `${Math.round(start)}–${Math.round(end)} m`;
  }
  return `${(start / UI_CONFIG.metersPerKilometer).toFixed(
    UI_CONFIG.kilometersDecimals,
  )}–${(end / UI_CONFIG.metersPerKilometer).toFixed(
    UI_CONFIG.kilometersDecimals,
  )} km`;
}

export function programResistanceBounds(
  phase: WorkoutPhase,
): [number, number] {
  return isDistancePhase(phase)
    ? distanceResistanceBand(phase)
    : resistanceBand(phase);
}

export interface ProgramSummary {
  length: string;
  subtitle: string;
  metaItems: { value: number; label: string }[];
}

export function programSummary(program: WorkoutProgram): ProgramSummary {
  const intervals = program.phases.filter(
    (phase) => phase.kind === 'interval',
  ).length;
  if (isDistanceProgram(program)) {
    const segments = program.phases.length;
    const length = programLengthLabel(program);
    return {
      length,
      subtitle: `${length} · ${intervals} intervals · ${segments} segments`,
      metaItems: [
        { value: intervals, label: 'intervals' },
        { value: segments, label: 'segments' },
      ],
    };
  }

  const phases = program.phases.length;
  const minutes = Math.round(programLength(program) / 60);
  return {
    length: programLengthLabel(program),
    subtitle: `${minutes} min · ${intervals} intervals · ${phases} phases`,
    metaItems: [
      { value: intervals, label: 'intervals' },
      { value: phases, label: 'phases' },
    ],
  };
}
