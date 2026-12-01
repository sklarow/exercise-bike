import {
  DISTANCE_FREE_WINDOW_M,
  isDistancePhase,
  isDistanceProgram,
  phaseLength,
  type PhaseKind,
  type WorkoutProgram,
} from '../../../../src/domain/workout';
import { formatDuration } from '../../../../src/format/duration';
import {
  formatEffort,
  formatResistanceTarget,
  formatRpm,
} from '../../../../src/format/workout';
import type { WorkoutSessionView as ProgramView } from '../../../../src/services/workout-session';
import { UI_CONFIG } from '../../config/ui.config';
import {
  formatProgramValue,
  programLengthLabel,
  programResistanceBounds,
  programSummary,
} from '../format';

const PHASE_KIND_LABELS: Record<PhaseKind, string> = {
  warmup: 'Warm-Up',
  interval: 'Interval',
  recovery: 'Recovery',
  cooldown: 'Cool-Down',
};

export interface ProgramPanelModel {
  meta: string;
  kind: string;
  kindHidden: boolean;
  phaseTitle: string;
  timer: string;
  total: string;
  progressPercent: number;
  stateNote: string;
  targetsText: string;
  nextText: string;
  pauseDisabled: boolean;
  pauseState: 'running' | 'paused';
  pauseLabel: string;
  stopState: 'running' | 'done';
  stopLabel: string;
}

export function pauseNote(programView: ProgramView): string {
  return programView.status === 'auto-paused'
    ? 'Paused — start pedaling to resume'
    : programView.status === 'manual-paused'
      ? 'Paused'
      : '';
}

export function blockedNote(programView: ProgramView): string {
  if (
    programView.status !== 'running' ||
    !isDistanceProgram(programView.program) ||
    !programView.resistanceBlocked ||
    programView.requiredResistance === undefined
  ) {
    return '';
  }
  return `Set resistance to ${programView.requiredResistance} to count distance`;
}

export function freeTransitionNote(programView: ProgramView): string {
  const next = programView.next;
  if (
    !programView.freeTransition ||
    !next ||
    !isDistancePhase(next) ||
    programView.nextResistance === undefined
  ) {
    return '';
  }
  return `Free ${DISTANCE_FREE_WINDOW_M} m — adjust to ${programView.nextResistance} for ${next.title}`;
}

export function programStateNote(programView: ProgramView): string {
  return (
    pauseNote(programView) ||
    freeTransitionNote(programView) ||
    blockedNote(programView)
  );
}

export function nextLabel(programView: ProgramView): string {
  const next = programView.next;
  if (!next) return 'Next up: finish';
  if (isDistancePhase(next)) {
    return `Next up: ${next.title} · resistance ${next.resistance}`;
  }
  return `Next up: ${next.title} · ${formatRpm(next)}`;
}

export function scoreGrade(score: number): string {
  return (
    UI_CONFIG.scoreGrades.find((grade) => score >= grade.min)?.label ??
    UI_CONFIG.scoreGrades[UI_CONFIG.scoreGrades.length - 1].label
  );
}

function finishedPanel(
  programView: ProgramView,
  program: WorkoutProgram,
  meta: string,
): ProgramPanelModel {
  const distanceProgram = isDistanceProgram(program);
  return {
    meta,
    kind: 'Complete',
    kindHidden: true,
    phaseTitle: 'Program complete',
    timer: distanceProgram ? '0 m' : '0:00',
    total: `${programLengthLabel(program)} done`,
    progressPercent: 100,
    stateNote: distanceProgram
      ? `Finish time ${formatDuration(programView.elapsed)}`
      : '',
    targetsText: '',
    nextText: '',
    pauseDisabled: true,
    pauseState: 'running',
    pauseLabel: 'Pause program',
    stopState: 'done',
    stopLabel: 'Done',
  };
}

function armingPanel(programView: ProgramView): ProgramPanelModel | null {
  const program = programView.program;
  const phase = program.phases[0];
  if (!phase) return null;
  const [resistanceLow, resistanceHigh] = programResistanceBounds(phase);
  return {
    meta: `${program.name} · ${programSummary(program).subtitle}`,
    kind: 'Prepare',
    kindHidden: false,
    phaseTitle: 'Initial Adjustment',
    timer: formatDuration(
      Math.max(0, Math.ceil(programView.countdownRemaining)),
    ),
    total: `${programLengthLabel(program)} left`,
    progressPercent: 0,
    stateNote: programView.waitingForActivity
      ? 'Start pedaling to begin'
      : `Get ready for ${phase.title}`,
    nextText: isDistancePhase(phase)
      ? `Next up: ${phase.title} · resistance ${formatResistanceTarget(phase)}`
      : `Next up: ${phase.title} · ${formatRpm(phase)}`,
    targetsText: isDistancePhase(phase)
      ? `Resistance ${formatResistanceTarget(phase)}`
      : `${phase.title} · cadence ${formatRpm(phase)} · resistance ${resistanceLow}–${resistanceHigh}`,
    pauseDisabled: true,
    pauseState: 'running',
    pauseLabel: 'Pause program',
    stopState: 'running',
    stopLabel: 'Stop program',
  };
}

function activePanel(
  programView: ProgramView,
  meta: string,
): ProgramPanelModel | null {
  const program = programView.program;
  const position = programView.position;
  if (!position) return null;
  const phase = position.phase;
  const [resistanceLow, resistanceHigh] = programResistanceBounds(phase);
  const freeNext =
    programView.freeTransition &&
    programView.next &&
    isDistancePhase(programView.next)
      ? programView.next
      : null;
  const kindLabel = PHASE_KIND_LABELS[phase.kind];
  const paused =
    programView.status === 'auto-paused' ||
    programView.status === 'manual-paused';

  return {
    meta,
    kind: kindLabel,
    kindHidden: kindLabel === phase.title,
    phaseTitle: phase.title,
    timer: formatProgramValue(program, position.phaseRemaining),
    total: `${formatProgramValue(program, position.totalRemaining)} left`,
    progressPercent: Math.min(
      100,
      Math.max(0, (position.phaseElapsed / phaseLength(phase)) * 100),
    ),
    stateNote: programStateNote(programView),
    nextText: nextLabel(programView),
    targetsText: isDistancePhase(phase)
      ? freeNext
        ? `Free ${DISTANCE_FREE_WINDOW_M} m · next resistance ${freeNext.resistance} for ${freeNext.title}`
        : `Resistance ${formatResistanceTarget(phase)}`
      : `Target ${formatRpm(phase)} · effort ${formatEffort(phase)} · resistance ${resistanceLow}–${resistanceHigh}`,
    pauseDisabled: false,
    pauseState: paused ? 'paused' : 'running',
    pauseLabel: paused ? 'Resume program' : 'Pause program',
    stopState: 'running',
    stopLabel: 'Stop program',
  };
}

/** Pure view model for the Programs-tab live panel. */
export function programPanelModel(
  programView: ProgramView,
): ProgramPanelModel | null {
  const program = programView.program;
  const meta = `${program.name} · ${programSummary(program).subtitle}`;
  if (programView.status === 'finished') {
    return finishedPanel(programView, program, meta);
  }
  if (programView.status === 'arming') {
    return armingPanel(programView);
  }
  return activePanel(programView, meta);
}
