import { formatDuration, type BikeState } from '../../src/ftms';
import {
  MAX_AGE,
  MIN_AGE,
  heartRateZone,
  heartRateZoneColor,
  heartRateZoneRange,
  maxHeartRate,
} from '../../src/hr-zones';
import {
  CADENCE_HIIT,
  compareRange,
  formatEffort,
  formatRpm,
  programDuration,
  resistanceBand,
  type PhaseKind,
  type WorkoutPhase,
} from '../../src/program';
import type { ProgramScoreResult } from '../../src/program-score';
import type { SessionAverageValues } from '../../src/session-averages';
import { loadAge, saveAge } from './profile';
import type { ProgramView } from './program-player';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected';
export type ActivityState = 'unknown' | 'idle' | 'riding';
export type ViewMode = 'metrics' | 'programs' | 'ride';

export interface ProgramFinishView {
  distance?: number;
  energy?: number;
}

export interface ViewState {
  connection: ConnectionState;
  activity: ActivityState;
  mode: ViewMode;
  bike?: BikeState;
  averages?: SessionAverageValues;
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
  programStart: HTMLButtonElement;
  programMore: HTMLButtonElement;
  programTime: HTMLElement;
  programMeta: HTMLElement;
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
  programModalClose: HTMLButtonElement;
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
  ridePhaseCadenceRange: HTMLElement;
  ridePhaseResistanceRange: HTMLElement;
  ridePhaseCountdown: HTMLElement;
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
    programStart: byId<HTMLButtonElement>('program-start'),
    programMore: byId<HTMLButtonElement>('program-more'),
    programTime: byId('program-time'),
    programMeta: byId('program-meta'),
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
    ridePhaseCadenceRange: byId('ride-phase-cadence-range'),
    ridePhaseResistanceRange: byId('ride-phase-resistance-range'),
    ridePhaseCountdown: byId('ride-phase-countdown'),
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
  if (meters >= 1000) return { value: (meters / 1000).toFixed(2), unit: 'km' };
  return { value: String(Math.round(meters)), unit: 'm' };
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

const PROGRAM_MINUTES = Math.round(programDuration(CADENCE_HIIT) / 60);
const PROGRAM_INTERVALS = CADENCE_HIIT.phases.filter((phase) => phase.kind === 'interval').length;
const PROGRAM_PHASES = CADENCE_HIIT.phases.length;
const PROGRAM_META_TEXT = `${PROGRAM_MINUTES} min · ${PROGRAM_INTERVALS} intervals · ${PROGRAM_PHASES} phases`;
const PROGRAM_META_LINE = `${CADENCE_HIIT.name} · ${PROGRAM_META_TEXT}`;

interface PhaseEntry {
  phase: WorkoutPhase;
  start: number;
  end: number;
}

let timelineSegments: HTMLButtonElement[] = [];
let planRows: HTMLElement[] = [];
let phaseEntries: PhaseEntry[] = [];
let lastAnnouncedPhase = '';
let lastAnnouncedStatus = '';

function showPhaseDetail(els: Elements, index: number): void {
  const entry = phaseEntries[index];
  if (!entry) return;

  els.programPhaseDetail.hidden = false;
  els.programTimelineHint.hidden = true;
  els.programPhaseDetailTitle.textContent = entry.phase.title;
  els.programPhaseDetailTime.textContent = `${formatDuration(entry.start)}–${formatDuration(entry.end)}`;

  const [resistanceLow, resistanceHigh] = resistanceBand(entry.phase);
  els.programPhaseDetailTargets.textContent = `${formatRpm(entry.phase)} · effort ${formatEffort(entry.phase)} · resistance ${resistanceLow}–${resistanceHigh}`;
  els.programPhaseDetailFocus.textContent = entry.phase.focus;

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

/** Build the plan table, timeline, and program meta once from the data. */
export function initProgramUI(els: Elements): void {
  timelineSegments = [];
  planRows = [];
  phaseEntries = [];
  els.programTimeline.replaceChildren();
  els.programPlan.replaceChildren();

  els.programTime.textContent = formatDuration(programDuration(CADENCE_HIIT));

  const metaItems = [
    { value: PROGRAM_INTERVALS, label: 'intervals' },
    { value: PROGRAM_PHASES, label: 'phases' },
  ];
  els.programMeta.replaceChildren(
    ...metaItems.map(({ value, label }) => {
      const item = document.createElement('span');
      item.className = 'program-meta-item';
      const strong = document.createElement('b');
      strong.textContent = String(value);
      item.append(strong, document.createTextNode(` ${label}`));
      return item;
    }),
  );
  els.programsMeta.textContent = PROGRAM_META_LINE;

  els.programPhaseDetail.hidden = true;
  els.programTimelineHint.hidden = false;

  els.programPhaseDetailClose.onclick = () => {
    closePhaseDetail(els);
  };

  let start = 0;
  let intervalNumber = 0;
  let recoveryNumber = 0;

  for (const [index, phase] of CADENCE_HIIT.phases.entries()) {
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

    const end = start + phase.durationSec;
    phaseEntries.push({ phase, start, end });

    const segment = document.createElement('button');
    segment.type = 'button';
    segment.className = `program-timeline-segment kind-${phase.kind}`;
    segment.style.flexGrow = String(phase.durationSec);
    segment.setAttribute('aria-pressed', 'false');
    segment.setAttribute(
      'aria-label',
      `${phase.title}, ${formatDuration(start)} to ${formatDuration(end)}, ${formatRpm(phase)}, effort ${formatEffort(phase)}`,
    );
    segment.title = `${phase.title} · ${formatDuration(start)}–${formatDuration(end)} · ${formatRpm(phase)} · effort ${formatEffort(phase)}`;
    segment.addEventListener('click', () => showPhaseDetail(els, index));
    const segmentLabel = document.createElement('span');
    segmentLabel.className = 'program-timeline-label';
    segmentLabel.textContent = shortLabel;
    segment.append(segmentLabel);
    els.programTimeline.append(segment);
    timelineSegments.push(segment);

    const row = document.createElement('div');
    row.className = 'program-plan-row';

    const time = document.createElement('span');
    time.className = 'plan-time';
    time.textContent = `${formatDuration(start)}–${formatDuration(end)}`;

    const phaseCell = document.createElement('span');
    phaseCell.className = 'plan-phase';
    const phaseName = document.createElement('span');
    phaseName.className = 'plan-phase-name';
    phaseName.textContent = phase.title;
    const focus = document.createElement('span');
    focus.className = 'plan-focus';
    focus.textContent = phase.focus;
    phaseCell.append(phaseName, focus);

    const rpm = document.createElement('span');
    rpm.className = 'plan-rpm';
    rpm.textContent = formatRpm(phase);

    const [resistanceLow, resistanceHigh] = resistanceBand(phase);
    const effort = document.createElement('span');
    effort.className = 'plan-effort';
    effort.textContent = `${formatEffort(phase)} · ${resistanceLow}–${resistanceHigh}`;

    row.append(time, phaseCell, rpm, effort);
    els.programPlan.append(row);
    planRows.push(row);

    start = end;
  }
}

function pauseNote(programView: ProgramView): string {
  return programView.status === 'auto-paused'
    ? 'Paused — start pedaling to resume'
    : programView.status === 'manual-paused'
      ? 'Paused'
      : '';
}

function nextLabel(programView: ProgramView): string {
  return programView.next
    ? `Next up: ${programView.next.title} · ${formatRpm(programView.next)}`
    : 'Next up: finish';
}

function scoreGrade(score: number): string {
  if (score >= 90) return 'Outstanding';
  if (score >= 80) return 'Strong ride';
  if (score >= 65) return 'Solid effort';
  if (score >= 50) return 'Good work';
  return 'Keep building';
}

/** Programs tab live panel; the ride has its own cockpit. */
function fillProgramsSummary(els: Elements, programView: ProgramView): void {
  if (programView.status === 'finished') {
    els.programsKind.hidden = true;
    els.programsKind.textContent = 'Complete';
    els.programsPhaseTitle.textContent = 'Program complete';
    els.programsTimer.textContent = '0:00';
    els.programsTotal.textContent = `${formatDuration(programView.total)} done`;
    els.programsProgress.style.width = '100%';
    els.programsStateNote.textContent = '';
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
    const phase = programView.program.phases[0];
    if (!phase) return;
    const [resistanceLow, resistanceHigh] = resistanceBand(phase);

    els.programsKind.hidden = false;
    els.programsKind.textContent = 'Prepare';
    els.programsPhaseTitle.textContent = 'Initial Adjustment';
    els.programsTimer.textContent = formatDuration(
      Math.max(0, Math.ceil(programView.countdownRemaining)),
    );
    els.programsTotal.textContent = `${formatDuration(programView.total)} left`;
    els.programsProgress.style.width = '0%';
    els.programsStateNote.textContent = programView.waitingForActivity
      ? 'Start pedaling to begin'
      : `Get ready for ${phase.title}`;
    els.programsNext.textContent = `Next up: ${phase.title} · ${formatRpm(phase)}`;
    els.programsTargetsText.textContent = `${phase.title} · cadence ${formatRpm(phase)} · resistance ${resistanceLow}–${resistanceHigh}`;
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
  const [resistanceLow, resistanceHigh] = resistanceBand(phase);
  const kindLabel = PHASE_KIND_LABELS[phase.kind];

  els.programsKind.hidden = kindLabel === phase.title;
  els.programsKind.textContent = kindLabel;
  els.programsPhaseTitle.textContent = phase.title;
  els.programsTimer.textContent = formatDuration(Math.max(0, Math.ceil(position.phaseRemaining)));
  els.programsTotal.textContent = `${formatDuration(Math.max(0, Math.ceil(position.totalRemaining)))} left`;
  els.programsProgress.style.width = `${Math.min(100, Math.max(0, (position.phaseElapsed / phase.durationSec) * 100))}%`;
  els.programsStateNote.textContent = pauseNote(programView);
  els.programsNext.textContent = nextLabel(programView);
  els.programsTargetsText.textContent = `Target ${formatRpm(phase)} · effort ${formatEffort(phase)} · resistance ${resistanceLow}–${resistanceHigh}`;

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
  const status = programView?.status;
  const position = active ? (programView?.position ?? null) : null;
  const adjusting = active && status === 'arming';
  const phase = position?.phase ?? (adjusting ? programView?.program.phases[0] : undefined);
  const paused = status === 'auto-paused' || status === 'manual-paused';

  const showTopPhase = active && status !== 'finished' && phase !== undefined;
  // The violet cue runs for the whole initial adjustment and for the first
  // 10 seconds of later phases. The first phase follows that adjustment
  // directly, so it would only repeat the same cue.
  const phaseStarting =
    showTopPhase &&
    (adjusting ||
      (status === 'running' &&
        position !== null &&
        position.index > 0 &&
        position.phaseElapsed < 10));
  const phaseEnding =
    showTopPhase && status === 'running' && position !== null && position.phaseRemaining <= 10;

  els.ridePhaseTop.hidden = !showTopPhase;
  els.ridePhaseTop.dataset.state = !showTopPhase
    ? ''
    : phaseStarting
      ? 'starting'
      : phaseEnding
        ? 'ending'
        : '';
  if (showTopPhase && phase) {
    const [targetLow, targetHigh] = resistanceBand(phase);
    els.ridePhaseName.textContent = adjusting
      ? 'Phase: Initial Adjustment'
      : `Phase: ${phase.title}`;
    const cadenceRange = `${phase.rpm[0]}–${phase.rpm[1]}${phase.rpmOpenMax ? '+' : ''}`;
    els.ridePhaseCadenceRange.textContent = cadenceRange;
    els.ridePhaseResistanceRange.textContent = `${targetLow}–${targetHigh}`;
    els.ridePhaseTargets.setAttribute(
      'aria-label',
      `Cadence ${cadenceRange} rpm, resistance ${targetLow} to ${targetHigh}`,
    );
    const remaining = adjusting
      ? (programView?.countdownRemaining ?? 0)
      : (position?.phaseRemaining ?? 0);
    els.ridePhaseCountdown.textContent = formatDuration(Math.max(0, Math.ceil(remaining)));
    els.ridePhaseNote.hidden = !adjusting || !programView?.waitingForActivity;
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
  const [resistanceLow, resistanceHigh] = phase ? resistanceBand(phase) : [0, 0];

  const averages = state.averages;
  setValue(els.rideCadenceAvg, integer(averages?.cadence));
  setValue(els.rideResistanceAvg, integer(averages?.resistance));
  setValue(els.rideHrAvg, integer(averages?.heartRate));
  setValue(els.rideSpeedAvg, oneDecimal(averages?.speedKmh));
  setValue(els.rideCaloriesAvg, integer(averages?.kcalPerHour));

  setRideFeedback(
    els.rideCadenceValue,
    els.rideCadenceFeedback,
    cadence,
    active && phase
      ? {
          min: phase.rpm[0],
          max: phase.rpm[1],
          openMax: phase.rpmOpenMax,
          below: '↑ Pedal faster',
          above: '↓ Ease off',
        }
      : null,
  );
  setRideFeedback(
    els.rideResistanceValue,
    els.rideResistanceFeedback,
    resistance,
    active && phase
      ? { min: resistanceLow, max: resistanceHigh, below: '↑ Knob up', above: '↓ Knob down' }
      : null,
  );

  const heartRate = state.bike?.heartRate;
  const maxHr = maxHeartRate(loadAge());
  if (heartRate === undefined || !Number.isFinite(heartRate)) {
    setValue(els.rideHrValue, '—');
    els.rideHrValue.style.color = '';
    els.rideHrZone.textContent = 'No heart rate';
    els.rideHrDot.style.background = 'var(--ink-muted)';
  } else {
    setValue(els.rideHrValue, integer(heartRate));
    const zone = heartRateZone(heartRate, maxHr);
    const zoneColor = heartRateZoneColor(heartRate, maxHr);
    els.rideHrZone.textContent = zone === 0 ? 'Below zone 1' : `Zone ${zone}`;
    els.rideHrValue.style.color = zoneColor;
    els.rideHrDot.style.background = zoneColor;
  }

  if (active && position) {
    els.rideTimeLabel.textContent = 'Program left';
    setValue(els.rideTimeValue, formatDuration(Math.max(0, Math.ceil(position.totalRemaining))));
  } else if (adjusting && programView) {
    els.rideTimeLabel.textContent = 'Program left';
    setValue(els.rideTimeValue, formatDuration(programView.total));
  } else if (status === 'finished') {
    els.rideTimeLabel.textContent = 'Complete';
    setValue(els.rideTimeValue, '0:00');
  } else {
    els.rideTimeLabel.textContent = 'Elapsed';
    const elapsed = state.bike?.elapsedTime;
    setValue(els.rideTimeValue, elapsed === undefined ? '—' : formatDuration(elapsed));
  }
}

function renderProgram(els: Elements, state: ViewState): void {
  const programView = state.program ?? null;
  const active = programView !== null && programView.status !== 'idle';
  const riding = state.mode === 'ride';
  const status = programView?.status;

  els.programStart.disabled = active;
  els.programModalStart.disabled = active;
  els.programActive.hidden = !active;

  const position = programView?.position ?? null;
  const activeIndex = status === 'arming' ? 0 : position?.index;
  for (let index = 0; index < timelineSegments.length; index += 1) {
    const isActive = active && activeIndex === index;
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
    const score = state.programScore;
    const scoreValue = score?.score ?? 0;
    const cadencePercent = score?.cadencePercent ?? 0;
    const resistancePercent = score?.resistancePercent ?? 0;

    els.programFinishTitle.textContent = `${programView.program.name} - ${formatDuration(programView.total)}`;
    els.finishScore.textContent = String(scoreValue);
    els.finishGrade.textContent = scoreGrade(scoreValue);
    els.finishCadence.textContent = `${cadencePercent}%`;
    els.finishResistance.textContent = `${resistancePercent}%`;
    els.finishCadenceBar.style.width = `${cadencePercent}%`;
    els.finishResistanceBar.style.width = `${resistancePercent}%`;
    els.finishScoreRing.style.setProperty('stroke-dashoffset', String(100 - scoreValue));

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
  if (status === 'arming') {
    if (lastAnnouncedStatus !== 'arming') {
      const firstPhase = programView.program.phases[0];
      els.programLive.textContent = firstPhase
        ? `Initial adjustment. Get ready for ${firstPhase.title}, ${formatRpm(firstPhase)}.`
        : 'Initial adjustment. Get ready.';
      lastAnnouncedPhase = '';
    }
  } else if (status === 'running' && position) {
    const phaseKey = `${programView.program.id}:${position.index}`;
    if (lastAnnouncedStatus !== 'running') {
      els.programLive.textContent = `Go. ${position.phase.title}, ${formatRpm(position.phase)}.`;
      lastAnnouncedPhase = phaseKey;
    } else if (phaseKey !== lastAnnouncedPhase) {
      els.programLive.textContent = `${position.phase.title}. ${formatRpm(position.phase)}, effort ${formatEffort(position.phase)}.`;
      lastAnnouncedPhase = phaseKey;
    }
  } else if (status === 'finished' && lastAnnouncedStatus !== 'finished') {
    els.programLive.textContent = `${programView.program.name} complete.`;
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

  const distance = formatDistance(bike?.totalDistance);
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

export function initProfile(els: Elements): void {
  const age = loadAge();
  els.ageInput.value = String(age);
  els.maxHr.textContent = String(maxHeartRate(age));

  els.ageInput.addEventListener('input', () => {
    const parsed = Number(els.ageInput.value);
    if (Number.isFinite(parsed) && parsed >= MIN_AGE && parsed <= MAX_AGE) {
      saveAge(parsed);
      els.maxHr.textContent = String(maxHeartRate(parsed));
    }
  });

  els.ageInput.addEventListener('blur', () => {
    const normalized = saveAge(Number(els.ageInput.value));
    els.ageInput.value = String(normalized);
    els.maxHr.textContent = String(maxHeartRate(normalized));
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
    els.connectLabel.textContent = hasSavedDevice() ? 'Reconnect' : 'Connect';
  }
}

const DEVICE_KEY = 'yesoul-device-id';

export function hasSavedDevice(): boolean {
  return localStorage.getItem(DEVICE_KEY) !== null;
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
    text = hasSavedDevice()
      ? 'Tap Reconnect, or Connect to choose the bike again. Pedal once to wake it.'
      : 'Pedal once to wake the bike, then tap Connect. Close the YESOUL app first — the bike allows only one connection.';
  }

  els.hint.textContent = text;
  els.hint.hidden = text === '';
}

const THEME_KEY = 'yesoul-theme';

export function initTheme(): void {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === 'light' || stored === 'dark') {
    document.documentElement.dataset.theme = stored;
  }
}

function effectiveTheme(): 'light' | 'dark' {
  const stamped = document.documentElement.dataset.theme;
  if (stamped === 'light' || stamped === 'dark') return stamped;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function toggleTheme(): void {
  const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem(THEME_KEY, next);
}

export function updateThemeButtonLabel(button: HTMLElement): void {
  const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
  button.setAttribute('aria-label', `Switch to ${next} theme`);
  button.title = `Switch to ${next} theme`;
}
