import { WORKOUT_CONFIG } from '../../src/config/workout.config';
import {
  MAX_AGE,
  MIN_AGE,
  heartRateZone,
  heartRateZoneRange,
  maxHeartRate,
} from '../../src/domain/metrics/heart-rate';
import type { SessionAverageValues } from '../../src/domain/metrics/session-averages';
import type { BikeState } from '../../src/domain/telemetry/types';
import {
  DISTANCE_FREE_WINDOW_M,
  PROGRAMS,
  distanceResistanceBand,
  isDistancePhase,
  isDistanceProgram,
  phaseLength,
  programLength,
  resistanceBand,
  type PhaseKind,
  type WorkoutPhase,
  type WorkoutProgram,
} from '../../src/domain/workout';
import type { ProgramScoreResult } from '../../src/domain/workout/scoring';
import { formatDuration } from '../../src/format/duration';
import { compareRange } from '../../src/format/range';
import {
  formatEffort,
  formatResistanceTarget,
  formatRpm,
} from '../../src/format/workout';
import { ProfileService } from '../../src/services/profile';
import { UI_CONFIG } from './config/ui.config';
import type { WorkoutSessionView as ProgramView } from '../../src/services/workout-session';
import type { ThemeController } from './theme/controller';
import { heartRateColor } from './theme/zone-colors';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected';
export type ActivityState = 'unknown' | 'idle' | 'riding';
export type ViewMode = 'metrics' | 'programs' | 'ride';

export interface ProgramFinishView {
  distance?: number;
  energy?: number;
  seconds?: number;
}

export interface ViewState {
  connection: ConnectionState;
  activity: ActivityState;
  mode: ViewMode;
  bike?: BikeState;
  averages?: SessionAverageValues;
  maxHeartRate: number;
  savedDevice?: boolean;
  battery?: number;
  error?: string;
  unsupported?: boolean;
  simulated?: boolean;
  program?: ProgramView | null;
  programScore?: ProgramScoreResult;
  programFinish?: ProgramFinishView;
}

export interface Elements {
  app: HTMLElement;
  menuToggle: HTMLButtonElement;
  menuBackdrop: HTMLElement;
  menuPanel: HTMLElement;
  menuClose: HTMLButtonElement;
  connectionChip: HTMLElement;
  connectionText: HTMLElement;
  activityChip: HTMLElement;
  activityText: HTMLElement;
  battery: HTMLElement;
  connectButton: HTMLButtonElement;
  connectLabel: HTMLElement;
  installButton: HTMLButtonElement;
  installHelp: HTMLElement;
  installHelpClose: HTMLButtonElement;
  openInChrome: HTMLAnchorElement;
  viewTabs: HTMLButtonElement[];
  themeToggle: HTMLButtonElement;
  metricsView: HTMLElement;
  rideHud: HTMLElement;
  ridePower: HTMLElement;
  rideSpeed: HTMLElement;
  rideSpeedAvg: HTMLElement;
  rideDistance: HTMLElement;
  rideDistanceUnit: HTMLElement;
  rideCalories: HTMLElement;
  rideCaloriesAvg: HTMLElement;
  ageInput: HTMLInputElement;
  maxHr: HTMLElement;
  hint: HTMLElement;
  power: HTMLElement;
  cadence: HTMLElement;
  speed: HTMLElement;
  resistance: HTMLElement;
  resistanceMeter: HTMLElement;
  resistanceFill: HTMLElement;
  elapsed: HTMLElement;
  distance: HTMLElement;
  distanceUnit: HTMLElement;
  calories: HTMLElement;

  programsView: HTMLElement;
  programGrid: HTMLElement;
  programTimeline: HTMLElement;
  programTimelineHint: HTMLElement;
  programPhaseDetail: HTMLElement;
  programPhaseDetailTitle: HTMLElement;
  programPhaseDetailTime: HTMLElement;
  programPhaseDetailTargets: HTMLElement;
  programPhaseDetailFocus: HTMLElement;
  programPhaseDetailClose: HTMLButtonElement;
  programPlan: HTMLElement;
  programModal: HTMLElement;
  programModalTitle: HTMLElement;
  programModalSub: HTMLElement;
  programModalDesc: HTMLElement;
  programModalClose: HTMLElement;
  programModalCancel: HTMLButtonElement;
  programModalStart: HTMLButtonElement;
  programActive: HTMLElement;
  programsMeta: HTMLElement;
  programsKind: HTMLElement;
  programsPhaseTitle: HTMLElement;
  programsTimer: HTMLElement;
  programsTotal: HTMLElement;
  programsProgress: HTMLElement;
  programsTargetsText: HTMLElement;
  programsStateNote: HTMLElement;
  programsNext: HTMLElement;
  programsPause: HTMLButtonElement;
  programsStop: HTMLButtonElement;
  programsRide: HTMLButtonElement;

  ridePhaseTop: HTMLElement;
  ridePhaseName: HTMLElement;
  ridePhaseTargets: HTMLElement;
  ridePhaseCadenceLabel: HTMLElement;
  ridePhaseCadenceRange: HTMLElement;
  ridePhaseCadenceUnit: HTMLElement;
  ridePhaseTargetDivider: HTMLElement;
  ridePhaseResistanceLabel: HTMLElement;
  ridePhaseResistanceRange: HTMLElement;
  ridePhaseCountdown: HTMLElement;
  ridePhaseTip: HTMLElement;
  ridePhaseNote: HTMLElement;
  rideControls: HTMLElement;
  rideCadenceTile: HTMLElement;
  rideCadenceValue: HTMLElement;
  rideCadenceAvg: HTMLElement;
  rideCadenceFeedback: HTMLElement;
  rideResistanceTile: HTMLElement;
  rideResistanceValue: HTMLElement;
  rideResistanceAvg: HTMLElement;
  rideResistanceFeedback: HTMLElement;
  rideHrValue: HTMLElement;
  rideHrAvg: HTMLElement;
  rideHrZone: HTMLElement;
  rideHrDot: HTMLElement;
  rideTimeLabel: HTMLElement;
  rideTimeValue: HTMLElement;
  rideTimeUnit: HTMLElement;
  rideRaceTime: HTMLElement;
  rideRaceTimeValue: HTMLElement;
  programPause: HTMLButtonElement;
  programStop: HTMLButtonElement;
  rideReset: HTMLButtonElement;

  programFinish: HTMLElement;
  programFinishTitle: HTMLElement;
  programFinishStats: HTMLElement;
  programFinishDone: HTMLButtonElement;
  finishConfetti: HTMLCanvasElement;
  finishScore: HTMLElement;
  finishGrade: HTMLElement;
  finishCadence: HTMLElement;
  finishResistance: HTMLElement;
  finishCadenceBar: HTMLElement;
  finishResistanceBar: HTMLElement;
  finishScoreRing: SVGCircleElement;
  finishScorePanel: HTMLElement;
  finishBreakdown: HTMLElement;
  finishTime: HTMLElement;
  finishTimeValue: HTMLElement;
  stopConfirm: HTMLElement;
  stopConfirmCancel: HTMLButtonElement;
  stopConfirmAccept: HTMLButtonElement;
  resetConfirm: HTMLElement;
  resetConfirmCancel: HTMLButtonElement;
  resetConfirmAccept: HTMLButtonElement;
  programLive: HTMLElement;
}

export function getElements(): Elements {
  const byId = <T extends Element = HTMLElement>(id: string): T => {
    const element = document.getElementById(id);
    if (!element) throw new Error(`Missing element #${id}`);
    return element as unknown as T;
  };

  return {
    app: byId('app'),
    menuToggle: byId<HTMLButtonElement>('menu-toggle'),
    menuBackdrop: byId('menu-backdrop'),
    menuPanel: byId('app-menu'),
    menuClose: byId<HTMLButtonElement>('menu-close'),
    connectionChip: byId('connection-chip'),
    connectionText: byId('connection-text'),
    activityChip: byId('activity-chip'),
    activityText: byId('activity-text'),
    battery: byId('battery'),
    connectButton: byId<HTMLButtonElement>('connect-button'),
    connectLabel: byId('connect-label'),
    installButton: byId<HTMLButtonElement>('install-button'),
    installHelp: byId('install-help'),
    installHelpClose: byId<HTMLButtonElement>('install-help-close'),
    openInChrome: byId<HTMLAnchorElement>('open-in-chrome'),
    viewTabs: Array.from(document.querySelectorAll<HTMLButtonElement>('.app-menu-view')),
    themeToggle: byId<HTMLButtonElement>('theme-toggle'),
    metricsView: byId('metrics-view'),
    rideHud: byId('ride-hud'),
    ridePower: byId('ride-power'),
    rideSpeed: byId('ride-speed'),
    rideSpeedAvg: byId('ride-speed-avg'),
    rideDistance: byId('ride-distance'),
    rideDistanceUnit: byId('ride-distance-unit'),
    rideCalories: byId('ride-calories'),
    rideCaloriesAvg: byId('ride-calories-avg'),
    ageInput: byId<HTMLInputElement>('age-input'),
    maxHr: byId('max-hr'),
    hint: byId('hint'),
    power: byId('power-value'),
    cadence: byId('cadence-value'),
    speed: byId('speed-value'),
    resistance: byId('resistance-value'),
    resistanceMeter: byId('resistance-meter'),
    resistanceFill: byId('resistance-fill'),
    elapsed: byId('elapsed-value'),
    distance: byId('distance-value'),
    distanceUnit: byId('distance-unit'),
    calories: byId('calories-value'),

    programsView: byId('programs-view'),
    programGrid: byId('program-grid'),
    programTimeline: byId('program-timeline'),
    programTimelineHint: byId('program-timeline-hint'),
    programPhaseDetail: byId('program-phase-detail'),
    programPhaseDetailTitle: byId('program-phase-detail-title'),
    programPhaseDetailTime: byId('program-phase-detail-time'),
    programPhaseDetailTargets: byId('program-phase-detail-targets'),
    programPhaseDetailFocus: byId('program-phase-detail-focus'),
    programPhaseDetailClose: byId<HTMLButtonElement>('program-phase-detail-close'),
    programPlan: byId('program-plan'),
    programModal: byId('program-modal'),
    programModalTitle: byId('program-modal-title'),
    programModalSub: byId('program-modal-sub'),
    programModalDesc: byId('program-modal-desc'),
    programModalClose: byId<HTMLButtonElement>('program-modal-close'),
    programModalCancel: byId<HTMLButtonElement>('program-modal-cancel'),
    programModalStart: byId<HTMLButtonElement>('program-modal-start'),
    programActive: byId('program-active'),
    programsMeta: byId('programs-meta'),
    programsKind: byId('programs-kind'),
    programsPhaseTitle: byId('programs-phase-title'),
    programsTimer: byId('programs-timer'),
    programsTotal: byId('programs-total'),
    programsProgress: byId('programs-progress'),
    programsTargetsText: byId('programs-targets-text'),
    programsStateNote: byId('programs-state-note'),
    programsNext: byId('programs-next'),
    programsPause: byId<HTMLButtonElement>('programs-pause'),
    programsStop: byId<HTMLButtonElement>('programs-stop'),
    programsRide: byId<HTMLButtonElement>('programs-ride'),

    ridePhaseTop: byId('ride-phase-top'),
    ridePhaseName: byId('ride-phase-name'),
    ridePhaseTargets: byId('ride-phase-targets'),
    ridePhaseCadenceLabel: byId('ride-phase-cadence-label'),
    ridePhaseCadenceRange: byId('ride-phase-cadence-range'),
    ridePhaseCadenceUnit: byId('ride-phase-cadence-unit'),
    ridePhaseTargetDivider: byId('ride-phase-target-divider'),
    ridePhaseResistanceLabel: byId('ride-phase-resistance-label'),
    ridePhaseResistanceRange: byId('ride-phase-resistance-range'),
    ridePhaseCountdown: byId('ride-phase-countdown'),
    ridePhaseTip: byId('ride-phase-tip'),
    ridePhaseNote: byId('ride-phase-note'),
    rideControls: byId('ride-controls'),
    rideCadenceTile: byId('ride-cadence-tile'),
    rideCadenceValue: byId('ride-cadence-value'),
    rideCadenceAvg: byId('ride-cadence-avg'),
    rideCadenceFeedback: byId('ride-cadence-feedback'),
    rideResistanceTile: byId('ride-resistance-tile'),
    rideResistanceValue: byId('ride-resistance-value'),
    rideResistanceAvg: byId('ride-resistance-avg'),
    rideResistanceFeedback: byId('ride-resistance-feedback'),
    rideHrValue: byId('ride-hr-value'),
    rideHrAvg: byId('ride-hr-avg'),
    rideHrZone: byId('ride-hr-zone'),
    rideHrDot: byId('ride-hr-dot'),
    rideTimeLabel: byId('ride-time-label'),
    rideTimeValue: byId('ride-time-value'),
    rideTimeUnit: byId('ride-time-unit'),
    rideRaceTime: byId('ride-race-time'),
    rideRaceTimeValue: byId('ride-race-time-value'),
    programPause: byId<HTMLButtonElement>('program-pause'),
    programStop: byId<HTMLButtonElement>('program-stop'),
    rideReset: byId<HTMLButtonElement>('ride-reset'),

    programFinish: byId('program-finish'),
    programFinishTitle: byId('program-finish-title'),
    programFinishStats: byId('program-finish-stats'),
    programFinishDone: byId<HTMLButtonElement>('program-finish-done'),
    finishConfetti: byId<HTMLCanvasElement>('finish-confetti'),
    finishScore: byId('finish-score'),
    finishGrade: byId('finish-grade'),
    finishCadence: byId('finish-cadence'),
    finishResistance: byId('finish-resistance'),
    finishCadenceBar: byId('finish-cadence-bar'),
    finishResistanceBar: byId('finish-resistance-bar'),
    finishScoreRing: byId<SVGCircleElement>('finish-score-ring'),
    finishScorePanel: byId('finish-score-panel'),
    finishBreakdown: byId('finish-breakdown'),
    finishTime: byId('finish-time'),
    finishTimeValue: byId('finish-time-value'),
    stopConfirm: byId('stop-confirm'),
    stopConfirmCancel: byId<HTMLButtonElement>('stop-confirm-cancel'),
    stopConfirmAccept: byId<HTMLButtonElement>('stop-confirm-accept'),
    resetConfirm: byId('reset-confirm'),
    resetConfirmCancel: byId<HTMLButtonElement>('reset-confirm-cancel'),
    resetConfirmAccept: byId<HTMLButtonElement>('reset-confirm-accept'),
    programLive: byId('program-live'),
  };
}

function integer(value: number | undefined): string {
  return value === undefined ? '—' : String(Math.round(value));
}

function oneDecimal(value: number | undefined): string {
  return value === undefined ? '—' : value.toFixed(1);
}

function formatDistance(meters: number | undefined): { value: string; unit: string } {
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

function compactDistance(meters: number): string {
  const safe = Math.max(0, meters);
  if (safe >= UI_CONFIG.metersPerKilometer) {
    return `${Number(
      (safe / UI_CONFIG.metersPerKilometer).toFixed(UI_CONFIG.kilometersDecimals),
    )} km`;
  }
  return `${Math.round(safe)} m`;
}

/** Program distance is the only distance shown while a distance program is active. */
function displayedDistance(state: ViewState): number | undefined {
  const program = state.program;
  if (program && program.status !== 'idle' && isDistanceProgram(program.program)) {
    return program.progress;
  }
  return state.bike?.totalDistance;
}

function programLengthLabel(program: WorkoutProgram): string {
  return isDistanceProgram(program)
    ? compactDistance(programLength(program))
    : formatDuration(programLength(program));
}

function formatProgramAmount(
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

function formatProgramValue(program: WorkoutProgram, value: number): string {
  const amount = formatProgramAmount(program, value);
  return amount.unit ? `${amount.value} ${amount.unit}` : amount.value;
}

function formatProgramRange(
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

function programResistanceBounds(phase: WorkoutPhase): [number, number] {
  return isDistancePhase(phase)
    ? distanceResistanceBand(phase)
    : resistanceBand(phase);
}

function programSummary(program: WorkoutProgram): {
  length: string;
  subtitle: string;
  metaItems: { value: number; label: string }[];
} {
  const intervals = program.phases.filter((phase) => phase.kind === 'interval').length;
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

/** Set a value and shrink the placeholder so a missing metric isn't a giant bar. */
function setValue(element: HTMLElement, text: string): void {
  element.textContent = text;
  element.classList.toggle('placeholder', text === '—');
}

/* Programs --------------------------------------------------------------- */

const PHASE_KIND_LABELS: Record<PhaseKind, string> = {
  warmup: 'Warm-Up',
  interval: 'Interval',
  recovery: 'Recovery',
  cooldown: 'Cool-Down',
};

interface PhaseEntry {
  phase: WorkoutPhase;
  start: number;
  end: number;
}

let timelineSegments: HTMLButtonElement[] = [];
let planRows: HTMLElement[] = [];
let phaseEntries: PhaseEntry[] = [];
let selectedProgram: WorkoutProgram | undefined;
let lastAnnouncedPhase = '';
let lastAnnouncedStatus = '';

function programMetaItem(value: number, label: string): HTMLElement {
  const item = document.createElement('span');
  item.className = 'program-meta-item';
  const strong = document.createElement('b');
  strong.textContent = String(value);
  item.append(strong, document.createTextNode(` ${label}`));
  return item;
}

function makeStartButton(program: WorkoutProgram): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'program-button primary program-start-button';
  button.dataset.programId = program.id;
  button.dataset.action = 'start';
  button.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>';
  button.append(document.createTextNode('Start program'));
  return button;
}

function makeMoreButton(program: WorkoutProgram): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'program-more';
  button.dataset.programId = program.id;
  button.dataset.action = 'more';
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-controls', 'program-modal');
  button.innerHTML =
    '<span>Show more info</span><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9.4 6.6 14.8 12l-5.4 5.4 1.4 1.4 6.8-6.8-6.8-6.8z" fill="currentColor" /></svg>';
  return button;
}

function buildProgramCards(els: Elements): void {
  els.programGrid.replaceChildren(
    ...PROGRAMS.map((program) => {
      const summary = programSummary(program);
      const card = document.createElement('article');
      card.className = 'program-tile';
      card.dataset.metric = program.metric;
      const titleId = `program-card-title-${program.id}`;
      card.setAttribute('aria-labelledby', titleId);

      const title = document.createElement('h2');
      title.className = 'program-tile-title';
      title.id = titleId;
      const length = document.createElement('span');
      length.className = 'program-tile-time';
      length.textContent = summary.length;
      const name = document.createElement('span');
      name.className = 'program-tile-name';
      name.textContent = program.name;
      title.append(length, name);

      const meta = document.createElement('div');
      meta.className = 'program-meta';
      meta.setAttribute('aria-label', 'Program summary');
      meta.append(
        ...summary.metaItems.map(({ value, label }) => programMetaItem(value, label)),
      );

      card.append(title, meta, makeStartButton(program), makeMoreButton(program));
      return card;
    }),
  );
}

function showPhaseDetail(els: Elements, index: number): void {
  const entry = phaseEntries[index];
  const program = selectedProgram;
  if (!entry || !program) return;

  els.programPhaseDetail.hidden = false;
  els.programTimelineHint.hidden = true;
  els.programPhaseDetailTitle.textContent = entry.phase.title;
  els.programPhaseDetailTime.textContent = formatProgramRange(
    program,
    entry.start,
    entry.end,
  );

  const [resistanceLow, resistanceHigh] = programResistanceBounds(entry.phase);
  if (isDistancePhase(entry.phase)) {
    els.programPhaseDetailTargets.textContent = `Resistance ${formatResistanceTarget(entry.phase)}`;
    els.programPhaseDetailFocus.hidden = true;
    els.programPhaseDetailFocus.textContent = '';
  } else {
    els.programPhaseDetailTargets.textContent = `${formatRpm(entry.phase)} · effort ${formatEffort(entry.phase)} · resistance ${resistanceLow}–${resistanceHigh}`;
    els.programPhaseDetailFocus.hidden = false;
    els.programPhaseDetailFocus.textContent = entry.phase.focus;
  }

  timelineSegments.forEach((segment, segmentIndex) => {
    const selected = segmentIndex === index;
    segment.classList.toggle('selected', selected);
    segment.setAttribute('aria-pressed', String(selected));
  });
}

function closePhaseDetail(els: Elements): void {
  els.programPhaseDetail.hidden = true;
  els.programTimelineHint.hidden = false;
  for (const segment of timelineSegments) {
    segment.classList.remove('selected');
    segment.setAttribute('aria-pressed', 'false');
  }
}

/** Collapse any tapped phase detail (e.g. when a program starts). */
export function resetProgramDetails(els: Elements): void {
  closePhaseDetail(els);
}

function buildProgramTimelineAndPlan(els: Elements, program: WorkoutProgram): void {
  timelineSegments = [];
  planRows = [];
  phaseEntries = [];
  els.programTimeline.replaceChildren();
  els.programPlan.replaceChildren();
  els.programTimelineHint.hidden = false;
  els.programTimelineHint.textContent = isDistanceProgram(program)
    ? 'Tap a segment for details.'
    : 'Tap a phase for details.';
  els.programPhaseDetail.hidden = true;

  let start = 0;
  let intervalNumber = 0;
  let recoveryNumber = 0;

  for (const [index, phase] of program.phases.entries()) {
    let shortLabel = 'W';
    if (phase.kind === 'interval') {
      intervalNumber += 1;
      shortLabel = `I${intervalNumber}`;
    } else if (phase.kind === 'recovery') {
      recoveryNumber += 1;
      shortLabel = `R${recoveryNumber}`;
    } else if (phase.kind === 'cooldown') {
      shortLabel = 'C';
    }

    const end = start + phaseLength(phase);
    phaseEntries.push({ phase, start, end });
    const range = formatProgramRange(program, start, end);

    const segment = document.createElement('button');
    segment.type = 'button';
    segment.className = `program-timeline-segment kind-${phase.kind}`;
    segment.style.flexGrow = String(phaseLength(phase));
    segment.setAttribute('aria-pressed', 'false');
    const ariaDetail = isDistancePhase(phase)
      ? `resistance ${phase.resistance}`
      : `${formatRpm(phase)}, effort ${formatEffort(phase)}`;
    segment.setAttribute('aria-label', `${phase.title}, ${range}, ${ariaDetail}`);
    segment.title = `${phase.title} · ${range} · ${ariaDetail}`;
    segment.addEventListener('click', () => showPhaseDetail(els, index));
    const segmentLabel = document.createElement('span');
    segmentLabel.className = 'program-timeline-label';
    segmentLabel.textContent = shortLabel;
    segment.append(segmentLabel);
    els.programTimeline.append(segment);
    timelineSegments.push(segment);

    const row = document.createElement('div');
    row.className = 'program-plan-row';
    if (isDistanceProgram(program)) row.classList.add('program-plan-row-distance');

    const time = document.createElement('span');
    time.className = 'plan-time';
    time.textContent = range;

    const phaseCell = document.createElement('span');
    phaseCell.className = 'plan-phase';
    const phaseName = document.createElement('span');
    phaseName.className = 'plan-phase-name';
    phaseName.textContent = phase.title;
    phaseCell.append(phaseName);
    if (!isDistancePhase(phase)) {
      const focus = document.createElement('span');
      focus.className = 'plan-focus';
      focus.textContent = phase.focus;
      phaseCell.append(focus);
    }

    row.append(time, phaseCell);
    if (isDistancePhase(phase)) {
      const resistance = document.createElement('span');
      resistance.className = 'plan-effort';
      resistance.textContent = `Resistance ${formatResistanceTarget(phase)}`;
      row.append(resistance);
    } else {
      const rpm = document.createElement('span');
      rpm.className = 'plan-rpm';
      rpm.textContent = formatRpm(phase);
      const [resistanceLow, resistanceHigh] = programResistanceBounds(phase);
      const effort = document.createElement('span');
      effort.className = 'plan-effort';
      effort.textContent = `${formatEffort(phase)} · ${resistanceLow}–${resistanceHigh}`;
      row.append(rpm, effort);
    }

    els.programPlan.append(row);
    planRows.push(row);
    start = end;
  }
}

/** Populate the shared modal for the selected program. */
export function populateProgramModal(els: Elements, program: WorkoutProgram): void {
  selectedProgram = program;
  const summary = programSummary(program);
  els.programModalTitle.textContent = program.name;
  els.programModalSub.textContent = summary.subtitle;
  els.programModalDesc.textContent = program.description;
  buildProgramTimelineAndPlan(els, program);
}

/** Build the program cards and bind the shared phase-detail close control. */
export function initProgramUI(els: Elements): void {
  buildProgramCards(els);
  els.programPhaseDetail.hidden = true;
  els.programPhaseDetailClose.onclick = () => {
    closePhaseDetail(els);
  };
}

function pauseNote(programView: ProgramView): string {
  return programView.status === 'auto-paused'
    ? 'Paused — start pedaling to resume'
    : programView.status === 'manual-paused'
      ? 'Paused'
      : '';
}

function blockedNote(programView: ProgramView): string {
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

function freeTransitionNote(programView: ProgramView): string {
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

function programStateNote(programView: ProgramView): string {
  return (
    pauseNote(programView) ||
    freeTransitionNote(programView) ||
    blockedNote(programView)
  );
}

function nextLabel(programView: ProgramView): string {
  const next = programView.next;
  if (!next) return 'Next up: finish';
  if (isDistancePhase(next)) {
    return `Next up: ${next.title} · resistance ${next.resistance}`;
  }
  return `Next up: ${next.title} · ${formatRpm(next)}`;
}

function scoreGrade(score: number): string {
  return (
    UI_CONFIG.scoreGrades.find((grade) => score >= grade.min)?.label ??
    UI_CONFIG.scoreGrades[UI_CONFIG.scoreGrades.length - 1].label
  );
}

/** Programs tab live panel; the ride has its own cockpit. */
function fillProgramsSummary(els: Elements, programView: ProgramView): void {
  const program = programView.program;
  const distanceProgram = isDistanceProgram(program);
  const summary = programSummary(program);
  els.programsMeta.textContent = `${program.name} · ${summary.subtitle}`;

  if (programView.status === 'finished') {
    els.programsKind.hidden = true;
    els.programsKind.textContent = 'Complete';
    els.programsPhaseTitle.textContent = 'Program complete';
    els.programsTimer.textContent = distanceProgram ? '0 m' : '0:00';
    els.programsTotal.textContent = `${programLengthLabel(program)} done`;
    els.programsProgress.style.width = '100%';
    els.programsStateNote.textContent = distanceProgram
      ? `Finish time ${formatDuration(programView.elapsed)}`
      : '';
    els.programsTargetsText.textContent = '';
    els.programsNext.textContent = '';
    els.programsPause.disabled = true;
    els.programsPause.dataset.state = 'running';
    els.programsPause.setAttribute('aria-label', 'Pause program');
    els.programsStop.dataset.state = 'done';
    els.programsStop.setAttribute('aria-label', 'Done');
    return;
  }

  if (programView.status === 'arming') {
    const phase = program.phases[0];
    if (!phase) return;
    const [resistanceLow, resistanceHigh] = programResistanceBounds(phase);

    els.programsKind.hidden = false;
    els.programsKind.textContent = 'Prepare';
    els.programsPhaseTitle.textContent = 'Initial Adjustment';
    els.programsTimer.textContent = formatDuration(
      Math.max(0, Math.ceil(programView.countdownRemaining)),
    );
    els.programsTotal.textContent = `${programLengthLabel(program)} left`;
    els.programsProgress.style.width = '0%';
    els.programsStateNote.textContent = programView.waitingForActivity
      ? 'Start pedaling to begin'
      : `Get ready for ${phase.title}`;
    els.programsNext.textContent = isDistancePhase(phase)
      ? `Next up: ${phase.title} · resistance ${formatResistanceTarget(phase)}`
      : `Next up: ${phase.title} · ${formatRpm(phase)}`;
    els.programsTargetsText.textContent = isDistancePhase(phase)
      ? `Resistance ${formatResistanceTarget(phase)}`
      : `${phase.title} · cadence ${formatRpm(phase)} · resistance ${resistanceLow}–${resistanceHigh}`;
    els.programsPause.disabled = true;
    els.programsPause.dataset.state = 'running';
    els.programsPause.setAttribute('aria-label', 'Pause program');
    els.programsStop.dataset.state = 'running';
    els.programsStop.setAttribute('aria-label', 'Stop program');
    return;
  }

  const position = programView.position;
  if (!position) return;

  const phase = position.phase;
  const [resistanceLow, resistanceHigh] = programResistanceBounds(phase);
  const freeNext =
    programView.freeTransition &&
    programView.next &&
    isDistancePhase(programView.next)
      ? programView.next
      : null;
  const kindLabel = PHASE_KIND_LABELS[phase.kind];

  els.programsKind.hidden = kindLabel === phase.title;
  els.programsKind.textContent = kindLabel;
  els.programsPhaseTitle.textContent = phase.title;
  els.programsTimer.textContent = formatProgramValue(program, position.phaseRemaining);
  els.programsTotal.textContent = `${formatProgramValue(program, position.totalRemaining)} left`;
  els.programsProgress.style.width = `${Math.min(100, Math.max(0, (position.phaseElapsed / phaseLength(phase)) * 100))}%`;
  els.programsStateNote.textContent = programStateNote(programView);
  els.programsNext.textContent = nextLabel(programView);
  els.programsTargetsText.textContent = isDistancePhase(phase)
    ? freeNext
      ? `Free ${DISTANCE_FREE_WINDOW_M} m · next resistance ${freeNext.resistance} for ${freeNext.title}`
      : `Resistance ${formatResistanceTarget(phase)}`
    : `Target ${formatRpm(phase)} · effort ${formatEffort(phase)} · resistance ${resistanceLow}–${resistanceHigh}`;

  const paused = programView.status === 'auto-paused' || programView.status === 'manual-paused';
  els.programsPause.dataset.state = paused ? 'paused' : 'running';
  els.programsPause.setAttribute('aria-label', paused ? 'Resume program' : 'Pause program');
  els.programsPause.disabled = false;
  els.programsStop.dataset.state = 'running';
  els.programsStop.setAttribute('aria-label', 'Stop program');
}

interface RideTarget {
  min: number;
  max: number;
  openMax?: boolean;
  below: string;
  above: string;
}

function setRideTimeAmount(
  els: Elements,
  amount: { value: string; unit?: string },
): void {
  setValue(els.rideTimeValue, amount.value);
  els.rideTimeUnit.textContent = amount.unit ?? '';
  els.rideTimeUnit.hidden = amount.unit === undefined;
}

function setRideFeedback(
  valueEl: HTMLElement,
  feedbackEl: HTMLElement,
  value: number | undefined,
  target: RideTarget | null,
): void {
  setValue(valueEl, integer(value));

  if (!target || value === undefined || !Number.isFinite(value)) {
    feedbackEl.hidden = true;
    feedbackEl.textContent = '';
    feedbackEl.dataset.state = '';
    return;
  }

  const status = compareRange(value, target.min, target.max, target.openMax === true);
  feedbackEl.hidden = false;
  if (status === 'on') {
    feedbackEl.textContent = '✓ On target';
    feedbackEl.dataset.state = 'on';
  } else {
    feedbackEl.textContent = status === 'below' ? target.below : target.above;
    feedbackEl.dataset.state = 'off';
  }
}

/** Two-row M3 control deck fixed to the bottom of the ride. */
function renderRideDashboard(
  els: Elements,
  state: ViewState,
  programView: ProgramView | null,
  active: boolean,
): void {
  const program = active ? programView?.program : undefined;
  const distanceProgram = program !== undefined && isDistanceProgram(program);
  const status = programView?.status;
  const position = active ? (programView?.position ?? null) : null;
  const adjusting = active && status === 'arming';
  const phase = position?.phase ?? (adjusting ? programView?.program.phases[0] : undefined);
  const paused = status === 'auto-paused' || status === 'manual-paused';
  const freeNextPhase =
    active &&
    programView?.freeTransition === true &&
    programView.next !== null &&
    isDistancePhase(programView.next)
      ? programView.next
      : null;
  const startingCueWindow = distanceProgram
    ? WORKOUT_CONFIG.phaseStartingCueDistanceM
    : WORKOUT_CONFIG.phaseStartingCueSeconds;
  const endingCueWindow = distanceProgram
    ? WORKOUT_CONFIG.phaseEndingCueDistanceM
    : WORKOUT_CONFIG.phaseEndingCueSeconds;

  const showTopPhase = active && status !== 'finished' && phase !== undefined;
  // The violet cue runs through the initial adjustment and the opening cue
  // window of later phases (time: 10 s, distance: 50 m).
  const phaseStarting =
    showTopPhase &&
    (adjusting ||
      (status === 'running' &&
        position !== null &&
        position.index > 0 &&
        position.phaseElapsed < startingCueWindow));
  const phaseEnding =
    showTopPhase &&
    status === 'running' &&
    position !== null &&
    position.phaseRemaining <= endingCueWindow;

  els.ridePhaseTop.hidden = !showTopPhase;
  els.ridePhaseTop.dataset.state = !showTopPhase
    ? ''
    : phaseStarting
      ? 'starting'
      : phaseEnding
        ? 'ending'
        : '';
  els.ridePhaseTip.hidden = distanceProgram || !showTopPhase;
  if (showTopPhase && phase) {
    const [targetLow, targetHigh] = programResistanceBounds(phase);
    const distancePhase = isDistancePhase(phase);
    els.ridePhaseName.textContent = adjusting
      ? 'Phase: Initial Adjustment'
      : `Phase: ${phase.title}`;
    els.ridePhaseCadenceLabel.hidden = distancePhase;
    els.ridePhaseCadenceRange.hidden = distancePhase;
    els.ridePhaseCadenceUnit.hidden = distancePhase;
    els.ridePhaseTargetDivider.hidden = distancePhase;
    if (distancePhase) {
      const next = freeNextPhase;
      els.ridePhaseResistanceLabel.textContent = next
        ? 'Next resistance:'
        : 'Resistance:';
      els.ridePhaseResistanceRange.textContent = formatResistanceTarget(
        next ?? phase,
      );
      els.ridePhaseTargets.setAttribute(
        'aria-label',
        next
          ? `Free ${DISTANCE_FREE_WINDOW_M} metres. Next resistance ${formatResistanceTarget(next)} for ${next.title}`
          : `Resistance ${formatResistanceTarget(phase)}`,
      );
    } else {
      const cadenceRange = `${phase.rpm[0]}–${phase.rpm[1]}${phase.rpmOpenMax ? '+' : ''}`;
      els.ridePhaseResistanceLabel.textContent = 'Resistance:';
      els.ridePhaseCadenceRange.textContent = cadenceRange;
      els.ridePhaseResistanceRange.textContent = `${targetLow}–${targetHigh}`;
      els.ridePhaseTargets.setAttribute(
        'aria-label',
        `Cadence ${cadenceRange} rpm, resistance ${targetLow} to ${targetHigh}`,
      );
    }
    const remaining = adjusting
      ? (programView?.countdownRemaining ?? 0)
      : (position?.phaseRemaining ?? 0);
    els.ridePhaseCountdown.textContent = adjusting
      ? formatDuration(Math.max(0, Math.ceil(remaining)))
      : program
        ? formatProgramValue(program, remaining)
        : '—';
    const blocked =
      distanceProgram &&
      status === 'running' &&
      programView?.resistanceBlocked === true &&
      programView.requiredResistance !== undefined;
    const waiting = adjusting && programView?.waitingForActivity;
    const free = freeNextPhase !== null;
    els.ridePhaseNote.hidden = !waiting && !blocked && !free;
    els.ridePhaseNote.textContent = waiting
      ? 'Start pedaling to begin'
      : free
        ? `Free ${DISTANCE_FREE_WINDOW_M} m — adjust to ${freeNextPhase.resistance} for ${freeNextPhase.title}`
        : blocked && programView?.requiredResistance !== undefined
          ? `Set resistance to ${programView.requiredResistance} to count distance`
          : '';
  }

  const showProgramControls = active && status !== 'finished';
  const showReset = !active;
  els.rideControls.hidden = !showProgramControls && !showReset;
  els.programPause.hidden = !showProgramControls || adjusting;
  els.programStop.hidden = !showProgramControls;
  els.rideReset.hidden = !showReset;
  if (showProgramControls) {
    els.programPause.dataset.state = paused ? 'paused' : 'running';
    els.programPause.setAttribute('aria-label', paused ? 'Resume program' : 'Pause program');
  }

  const cadence = state.bike?.instantaneousCadence;
  const resistance = state.bike?.resistanceLevel;
  const feedbackPhase = freeNextPhase ?? phase;
  const [resistanceLow, resistanceHigh] = feedbackPhase
    ? programResistanceBounds(feedbackPhase)
    : [0, 0];
  const feedbackResistance =
    distanceProgram && resistance !== undefined ? Math.round(resistance) : resistance;

  const averages = state.averages;
  setValue(els.rideCadenceAvg, integer(averages?.cadence));
  setValue(els.rideResistanceAvg, integer(averages?.resistance));
  setValue(els.rideHrAvg, integer(averages?.heartRate));
  setValue(els.rideSpeedAvg, oneDecimal(averages?.speedKmh));
  setValue(els.rideCaloriesAvg, integer(averages?.kcalPerHour));

  const cadenceTarget =
    active && phase && !isDistancePhase(phase)
      ? {
          min: phase.rpm[0],
          max: phase.rpm[1],
          openMax: phase.rpmOpenMax,
          below: '↑ Pedal faster',
          above: '↓ Ease off',
        }
      : null;
  setRideFeedback(els.rideCadenceValue, els.rideCadenceFeedback, cadence, cadenceTarget);
  setRideFeedback(
    els.rideResistanceValue,
    els.rideResistanceFeedback,
    feedbackResistance,
    active && feedbackPhase
      ? { min: resistanceLow, max: resistanceHigh, below: '↑ Knob up', above: '↓ Knob down' }
      : null,
  );

  const heartRate = state.bike?.heartRate;
  const maxHr = state.maxHeartRate;
  if (heartRate === undefined || !Number.isFinite(heartRate)) {
    setValue(els.rideHrValue, '—');
    els.rideHrValue.style.color = '';
    els.rideHrZone.textContent = 'No heart rate';
    els.rideHrDot.style.background = 'var(--ink-muted)';
  } else {
    setValue(els.rideHrValue, integer(heartRate));
    const zone = heartRateZone(heartRate, maxHr);
    const zoneColor = heartRateColor(heartRate, maxHr);
    els.rideHrZone.textContent = zone === 0 ? 'Below zone 1' : `Zone ${zone}`;
    els.rideHrValue.style.color = zoneColor;
    els.rideHrDot.style.background = zoneColor;
  }

  if (active && position && program) {
    els.rideTimeLabel.textContent = distanceProgram ? 'Distance left' : 'Program left';
    setRideTimeAmount(els, formatProgramAmount(program, position.totalRemaining));
  } else if (adjusting && programView && program) {
    els.rideTimeLabel.textContent = distanceProgram ? 'Distance left' : 'Program left';
    setRideTimeAmount(els, formatProgramAmount(program, programLength(program)));
  } else if (status === 'finished') {
    els.rideTimeLabel.textContent = 'Complete';
    setRideTimeAmount(
      els,
      program ? formatProgramAmount(program, 0) : { value: '—' },
    );
  } else {
    els.rideTimeLabel.textContent = 'Elapsed';
    const elapsed = state.bike?.elapsedTime;
    setRideTimeAmount(els, {
      value: elapsed === undefined ? '—' : formatDuration(elapsed),
    });
  }

  els.rideRaceTime.hidden = !(
    active &&
    distanceProgram &&
    programView !== null
  );
  if (programView && distanceProgram) {
    els.rideRaceTimeValue.textContent = formatDuration(programView.elapsed);
  }
}

function renderProgram(els: Elements, state: ViewState): void {
  const programView = state.program ?? null;
  const active = programView !== null && programView.status !== 'idle';
  const riding = state.mode === 'ride';
  const status = programView?.status;

  for (const button of els.programGrid.querySelectorAll<HTMLButtonElement>(
    '.program-start-button',
  )) {
    button.disabled = active;
  }
  els.programModalStart.disabled = active;
  els.programActive.hidden = !active;

  const position = programView?.position ?? null;
  const activeIndex = status === 'arming' ? 0 : position?.index;
  const modalProgramIsActive =
    active && selectedProgram !== undefined && programView?.program.id === selectedProgram.id;
  for (let index = 0; index < timelineSegments.length; index += 1) {
    const isActive = modalProgramIsActive && activeIndex === index;
    timelineSegments[index].classList.toggle('active', isActive);
    planRows[index]?.classList.toggle('active', isActive);
  }

  els.programFinish.hidden = !riding || !active || status !== 'finished';

  if (active && programView) fillProgramsSummary(els, programView);
  if (riding) renderRideDashboard(els, state, programView, active);
  else els.ridePhaseTop.hidden = true;

  if (!programView || !active) {
    lastAnnouncedPhase = '';
    lastAnnouncedStatus = '';
    els.programLive.textContent = '';
    return;
  }

  if (status === 'finished') {
    const distanceProgram = isDistanceProgram(programView.program);
    const score = state.programScore;
    const scoreValue = score?.score ?? 0;
    els.programFinishTitle.textContent = `${programView.program.name} - ${programLengthLabel(programView.program)}`;

    els.finishScorePanel.hidden = distanceProgram;
    els.finishBreakdown.hidden = distanceProgram;
    els.finishTime.hidden = !distanceProgram;
    if (distanceProgram) {
      els.finishTimeValue.textContent = formatDuration(
        state.programFinish?.seconds ?? programView.elapsed,
      );
    } else {
      const cadencePercent = score?.cadencePercent ?? 0;
      const resistancePercent = score?.resistancePercent ?? 0;
      els.finishScore.textContent = String(scoreValue);
      els.finishGrade.textContent = scoreGrade(scoreValue);
      els.finishCadence.textContent = `${cadencePercent}%`;
      els.finishResistance.textContent = `${resistancePercent}%`;
      els.finishCadenceBar.style.width = `${cadencePercent}%`;
      els.finishResistanceBar.style.width = `${resistancePercent}%`;
      els.finishScoreRing.style.setProperty('stroke-dashoffset', String(100 - scoreValue));
    }

    // Freeze the finish numbers at the moment the program completed; the
    // rider may keep pedaling while reading the result.
    const finish = state.programFinish;
    const distance = formatDistance(finish?.distance);
    const distanceText = distance.value === '—' ? '—' : `${distance.value} ${distance.unit}`;
    const calories =
      finish?.energy === undefined ? '—' : `${Math.round(finish.energy)} kcal`;
    els.programFinishStats.textContent = `${distanceText} · ${calories}`;
  }

  // Only phase changes and GO are announced; the ticking timer is silent.
  const distanceProgram = isDistanceProgram(programView.program);
  if (status === 'arming') {
    if (lastAnnouncedStatus !== 'arming') {
      const firstPhase = programView.program.phases[0];
      els.programLive.textContent = firstPhase
        ? isDistancePhase(firstPhase)
          ? `Initial adjustment. Get ready for ${firstPhase.title}.`
          : `Initial adjustment. Get ready for ${firstPhase.title}, ${formatRpm(firstPhase)}.`
        : 'Initial adjustment. Get ready.';
      lastAnnouncedPhase = '';
    }
  } else if (status === 'running' && position) {
    const phaseKey = `${programView.program.id}:${position.index}`;
    if (lastAnnouncedStatus !== 'running') {
      els.programLive.textContent = isDistancePhase(position.phase)
        ? `Go. ${position.phase.title}.`
        : `Go. ${position.phase.title}, ${formatRpm(position.phase)}.`;
      lastAnnouncedPhase = phaseKey;
    } else if (phaseKey !== lastAnnouncedPhase) {
      els.programLive.textContent = isDistancePhase(position.phase)
        ? `${position.phase.title}.`
        : `${position.phase.title}. ${formatRpm(position.phase)}, effort ${formatEffort(position.phase)}.`;
      lastAnnouncedPhase = phaseKey;
    }
  } else if (status === 'finished' && lastAnnouncedStatus !== 'finished') {
    els.programLive.textContent = distanceProgram
      ? `${programView.program.name} complete in ${formatDuration(programView.elapsed)}.`
      : `${programView.program.name} complete.`;
  }

  lastAnnouncedStatus = status ?? '';
}

export function render(els: Elements, state: ViewState): void {
  const bike = state.bike;
  els.app.dataset.connection = state.connection;
  applyMode(els, state.mode);

  const simulated = state.simulated === true;
  const connectionLabel = simulated
    ? 'Simulated'
    : state.connection === 'connected'
      ? 'Connected'
      : state.connection === 'connecting'
        ? 'Connecting…'
        : 'Disconnected';
  els.connectionChip.dataset.state = simulated ? 'simulated' : state.connection;
  els.connectionText.textContent = connectionLabel;
  els.menuToggle.dataset.state = simulated ? 'simulated' : state.connection;

  const showActivity = state.connection === 'connected' && state.activity !== 'unknown';
  els.activityChip.hidden = !showActivity;
  if (showActivity) {
    els.activityChip.dataset.state = state.activity;
    els.activityText.textContent = state.activity === 'idle' ? 'Idle' : 'Riding';
  }

  els.battery.hidden = state.battery === undefined;
  if (state.battery !== undefined) els.battery.textContent = `Battery ${state.battery}%`;

  setValue(els.power, integer(bike?.instantaneousPower));
  setValue(els.cadence, integer(bike?.instantaneousCadence));
  setValue(els.speed, oneDecimal(bike?.instantaneousSpeed));
  setValue(els.resistance, integer(bike?.resistanceLevel));

  const resistance = bike?.resistanceLevel;
  const percent = resistance === undefined ? 0 : Math.max(0, Math.min(100, resistance));
  els.resistanceFill.style.width = `${percent}%`;
  els.resistanceMeter.setAttribute('aria-valuenow', String(Math.round(percent)));

  setValue(els.elapsed, bike?.elapsedTime === undefined ? '—' : formatDuration(bike.elapsedTime));

  const distance = formatDistance(displayedDistance(state));
  setValue(els.distance, distance.value);
  els.distanceUnit.textContent = distance.unit;

  setValue(els.calories, integer(bike?.totalEnergy));

  setValue(els.ridePower, integer(bike?.instantaneousPower));
  setValue(els.rideSpeed, oneDecimal(bike?.instantaneousSpeed));
  setValue(els.rideDistance, distance.value);
  els.rideDistanceUnit.textContent = distance.unit;
  setValue(els.rideCalories, integer(bike?.totalEnergy));

  renderProgram(els, state);
}

export function initProfile(
  els: Elements,
  profile: ProfileService,
  onMaxHeartRateChange: (maxHr: number) => void,
): void {
  const age = profile.getAge();
  els.ageInput.value = String(age);
  els.maxHr.textContent = String(maxHeartRate(age));

  els.ageInput.addEventListener('input', () => {
    const parsed = Number(els.ageInput.value);
    if (Number.isFinite(parsed) && parsed >= MIN_AGE && parsed <= MAX_AGE) {
      const maxHr = maxHeartRate(profile.setAge(parsed));
      els.maxHr.textContent = String(maxHr);
      onMaxHeartRateChange(maxHr);
    }
  });

  els.ageInput.addEventListener('blur', () => {
    const normalized = profile.setAge(Number(els.ageInput.value));
    const maxHr = maxHeartRate(normalized);
    els.ageInput.value = String(normalized);
    els.maxHr.textContent = String(maxHr);
    onMaxHeartRateChange(maxHr);
  });
}

export function applyMode(els: Elements, mode: ViewMode): void {
  const riding = mode === 'ride';
  els.app.dataset.mode = mode;
  els.metricsView.hidden = mode !== 'metrics';
  els.programsView.hidden = mode !== 'programs';
  els.rideHud.hidden = !riding;
  for (const tab of els.viewTabs) {
    if (tab.dataset.view === mode) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  document.body.classList.toggle('riding', riding);
}

export function setConnectButton(els: Elements, state: ViewState): void {
  if (state.unsupported) {
    els.connectLabel.textContent = 'Unavailable';
    els.connectButton.disabled = true;
    return;
  }

  if (state.simulated) {
    els.connectLabel.textContent = 'Connect';
    els.connectButton.disabled = false;
    return;
  }

  els.connectButton.disabled = state.connection === 'connecting';
  if (state.connection === 'connecting') {
    els.connectLabel.textContent = 'Connecting…';
  } else if (state.connection === 'connected') {
    els.connectLabel.textContent = 'Disconnect';
  } else {
    els.connectLabel.textContent = state.savedDevice
      ? 'Reconnect'
      : 'Connect';
  }
}

export function renderHint(els: Elements, state: ViewState): void {
  let text = '';

  if (state.simulated) {
    text = 'Simulated inputs — adjust the values in the Sim panel.';
  } else if (state.unsupported) {
    text =
      'Web Bluetooth is not available in this browser. Open this page in Chrome on Android, or Chrome/Edge on a computer, over HTTPS.';
  } else if (state.error) {
    text = `${state.error} Pedal once to wake the bike and close the YESOUL app — the bike allows only one connection.`;
  } else if (state.connection === 'connecting') {
    text = 'Pick your bike in the Bluetooth chooser.';
  } else if (state.connection === 'connected') {
    text = state.bike
      ? ''
      : 'Connected. Start pedaling — the bike may only report data once it moves.';
  } else {
    text = state.savedDevice
      ? 'Tap Reconnect, or Connect to choose the bike again. Pedal once to wake it.'
      : 'Pedal once to wake the bike, then tap Connect. Close the YESOUL app first — the bike allows only one connection.';
  }

  els.hint.textContent = text;
  els.hint.hidden = text === '';
}

export function updateThemeButtonLabel(
  button: HTMLElement,
  theme: Pick<ThemeController, 'effective'>,
): void {
  const next = theme.effective() === 'dark' ? 'light' : 'dark';
  button.setAttribute('aria-label', `Switch to ${next} theme`);
  button.title = `Switch to ${next} theme`;
}
