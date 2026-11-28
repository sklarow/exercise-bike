import { formatDuration, type BikeState } from '../../src/ftms';
import { MAX_AGE, MIN_AGE, maxHeartRate } from '../../src/hr-zones';
import {
  CADENCE_HIIT,
  compareRange,
  formatEffort,
  formatRpm,
  programDuration,
  resistanceBand,
  rpmBand,
  type PhaseKind,
  type WorkoutPhase,
} from '../../src/program';
import { loadAge, saveAge } from './profile';
import type { ProgramView } from './program-player';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected';
export type ActivityState = 'unknown' | 'idle' | 'riding';
export type ViewMode = 'metrics' | 'programs' | 'ride';

export interface ViewState {
  connection: ConnectionState;
  activity: ActivityState;
  mode: ViewMode;
  bike?: BikeState;
  battery?: number;
  error?: string;
  unsupported?: boolean;
  simulated?: boolean;
  program?: ProgramView | null;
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
  viewTabs: HTMLButtonElement[];
  themeToggle: HTMLButtonElement;
  metricsView: HTMLElement;
  rideHud: HTMLElement;
  ridePower: HTMLElement;
  rideCadence: HTMLElement;
  rideSpeed: HTMLElement;
  rideDistance: HTMLElement;
  rideDistanceUnit: HTMLElement;
  rideElapsed: HTMLElement;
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
  programMeta: HTMLElement;
  programTimeline: HTMLElement;
  programTimelineHint: HTMLElement;
  programPhaseDetail: HTMLElement;
  programPhaseDetailTitle: HTMLElement;
  programPhaseDetailTime: HTMLElement;
  programPhaseDetailTargets: HTMLElement;
  programPhaseDetailFocus: HTMLElement;
  programPhaseDetailClose: HTMLButtonElement;
  programDetailsToggle: HTMLButtonElement;
  programPlan: HTMLElement;
  programActive: HTMLElement;
  programsMeta: HTMLElement;
  programsKind: HTMLElement;
  programsPhaseTitle: HTMLElement;
  programsTimer: HTMLElement;
  programsTotal: HTMLElement;
  programsProgress: HTMLElement;
  programsFocus: HTMLElement;
  programsTargetsText: HTMLElement;
  programsStateNote: HTMLElement;
  programsNext: HTMLElement;
  programsPause: HTMLButtonElement;
  programsStop: HTMLButtonElement;
  programsRide: HTMLButtonElement;

  programBanner: HTMLElement;
  programBannerProgram: HTMLElement;
  programKind: HTMLElement;
  programPhaseTitle: HTMLElement;
  programTimer: HTMLElement;
  programTotal: HTMLElement;
  programProgress: HTMLElement;
  programStateNote: HTMLElement;
  programPause: HTMLButtonElement;
  programStop: HTMLButtonElement;
  programTargets: HTMLElement;
  programCadenceTarget: HTMLElement;
  programCadenceBand: HTMLElement;
  programCadenceMarker: HTMLElement;
  programCadenceValue: HTMLElement;
  programCadenceFeedback: HTMLElement;
  programResistanceTarget: HTMLElement;
  programResistanceBand: HTMLElement;
  programResistanceMarker: HTMLElement;
  programResistanceValue: HTMLElement;
  programResistanceFeedback: HTMLElement;
  programFocus: HTMLElement;
  programNext: HTMLElement;

  programCountdown: HTMLElement;
  programCountdownNumber: HTMLElement;
  programCountdownNote: HTMLElement;
  programCountdownPhase: HTMLElement;
  programCountdownCancel: HTMLButtonElement;
  programTransition: HTMLElement;
  programTransitionTitle: HTMLElement;
  programTransitionTargets: HTMLElement;
  programFinish: HTMLElement;
  programFinishTitle: HTMLElement;
  programFinishStats: HTMLElement;
  programFinishDone: HTMLButtonElement;
  programLive: HTMLElement;
}

export function getElements(): Elements {
  const byId = <T extends HTMLElement>(id: string): T => {
    const element = document.getElementById(id);
    if (!element) throw new Error(`Missing element #${id}`);
    return element as T;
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
    viewTabs: Array.from(document.querySelectorAll<HTMLButtonElement>('.app-menu-view')),
    themeToggle: byId<HTMLButtonElement>('theme-toggle'),
    metricsView: byId('metrics-view'),
    rideHud: byId('ride-hud'),
    ridePower: byId('ride-power'),
    rideCadence: byId('ride-cadence'),
    rideSpeed: byId('ride-speed'),
    rideDistance: byId('ride-distance'),
    rideDistanceUnit: byId('ride-distance-unit'),
    rideElapsed: byId('ride-elapsed'),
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
    programMeta: byId('program-meta'),
    programTimeline: byId('program-timeline'),
    programTimelineHint: byId('program-timeline-hint'),
    programPhaseDetail: byId('program-phase-detail'),
    programPhaseDetailTitle: byId('program-phase-detail-title'),
    programPhaseDetailTime: byId('program-phase-detail-time'),
    programPhaseDetailTargets: byId('program-phase-detail-targets'),
    programPhaseDetailFocus: byId('program-phase-detail-focus'),
    programPhaseDetailClose: byId<HTMLButtonElement>('program-phase-detail-close'),
    programDetailsToggle: byId<HTMLButtonElement>('program-details-toggle'),
    programPlan: byId('program-plan'),
    programActive: byId('program-active'),
    programsMeta: byId('programs-meta'),
    programsKind: byId('programs-kind'),
    programsPhaseTitle: byId('programs-phase-title'),
    programsTimer: byId('programs-timer'),
    programsTotal: byId('programs-total'),
    programsProgress: byId('programs-progress'),
    programsFocus: byId('programs-focus'),
    programsTargetsText: byId('programs-targets-text'),
    programsStateNote: byId('programs-state-note'),
    programsNext: byId('programs-next'),
    programsPause: byId<HTMLButtonElement>('programs-pause'),
    programsStop: byId<HTMLButtonElement>('programs-stop'),
    programsRide: byId<HTMLButtonElement>('programs-ride'),

    programBanner: byId('program-banner'),
    programBannerProgram: byId('program-banner-program'),
    programKind: byId('program-kind'),
    programPhaseTitle: byId('program-phase-title'),
    programTimer: byId('program-timer'),
    programTotal: byId('program-total'),
    programProgress: byId('program-progress'),
    programStateNote: byId('program-state-note'),
    programPause: byId<HTMLButtonElement>('program-pause'),
    programStop: byId<HTMLButtonElement>('program-stop'),
    programTargets: byId('program-targets'),
    programCadenceTarget: byId('program-cadence-target'),
    programCadenceBand: byId('program-cadence-band'),
    programCadenceMarker: byId('program-cadence-marker'),
    programCadenceValue: byId('program-cadence-value'),
    programCadenceFeedback: byId('program-cadence-feedback'),
    programResistanceTarget: byId('program-resistance-target'),
    programResistanceBand: byId('program-resistance-band'),
    programResistanceMarker: byId('program-resistance-marker'),
    programResistanceValue: byId('program-resistance-value'),
    programResistanceFeedback: byId('program-resistance-feedback'),
    programFocus: byId('program-focus'),
    programNext: byId('program-next'),

    programCountdown: byId('program-countdown'),
    programCountdownNumber: byId('program-countdown-number'),
    programCountdownNote: byId('program-countdown-note'),
    programCountdownPhase: byId('program-countdown-phase'),
    programCountdownCancel: byId<HTMLButtonElement>('program-countdown-cancel'),
    programTransition: byId('program-transition'),
    programTransitionTitle: byId('program-transition-title'),
    programTransitionTargets: byId('program-transition-targets'),
    programFinish: byId('program-finish'),
    programFinishTitle: byId('program-finish-title'),
    programFinishStats: byId('program-finish-stats'),
    programFinishDone: byId<HTMLButtonElement>('program-finish-done'),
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

  const minutes = Math.round(programDuration(CADENCE_HIIT) / 60);
  const intervals = CADENCE_HIIT.phases.filter((phase) => phase.kind === 'interval').length;
  const phases = CADENCE_HIIT.phases.length;
  const metaText = `${minutes} min · ${intervals} intervals · ${phases} phases`;

  const metaItems = [
    { value: minutes, label: 'min' },
    { value: intervals, label: 'intervals' },
    { value: phases, label: 'phases' },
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
  els.programsMeta.textContent = `${CADENCE_HIIT.name} · ${metaText}`;
  els.programBannerProgram.textContent = `${CADENCE_HIIT.name} · ${metaText}`;

  els.programPhaseDetail.hidden = true;
  els.programTimelineHint.hidden = false;
  els.programPlan.classList.remove('expanded');
  els.programDetailsToggle.setAttribute('aria-expanded', 'false');
  els.programDetailsToggle.textContent = 'Show details';

  els.programDetailsToggle.onclick = () => {
    const expanded = els.programPlan.classList.toggle('expanded');
    els.programDetailsToggle.setAttribute('aria-expanded', String(expanded));
    els.programDetailsToggle.textContent = expanded ? 'Hide details' : 'Show details';
  };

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

interface TargetSpec {
  value: number | undefined;
  bandMin: number;
  bandMax: number;
  compareMin: number;
  compareMax: number;
  openMax?: boolean;
  scaleMax: number;
  label: string;
  unit: string;
  belowText: string;
  aboveText: string;
}

function updateTarget(
  targetEl: HTMLElement,
  bandEl: HTMLElement,
  markerEl: HTMLElement,
  valueEl: HTMLElement,
  feedbackEl: HTMLElement,
  spec: TargetSpec,
): void {
  targetEl.textContent = spec.label;

  const bandLeft = Math.max(0, Math.min(100, (spec.bandMin / spec.scaleMax) * 100));
  const bandRight = Math.max(0, Math.min(100, (spec.bandMax / spec.scaleMax) * 100));
  bandEl.style.left = `${bandLeft}%`;
  bandEl.style.width = `${Math.max(0, bandRight - bandLeft)}%`;

  const value = spec.value;
  if (value === undefined || !Number.isFinite(value)) {
    markerEl.hidden = true;
    valueEl.textContent = '—';
    feedbackEl.textContent = '';
    feedbackEl.dataset.state = '';
    return;
  }

  markerEl.hidden = false;
  markerEl.style.left = `${(Math.max(0, Math.min(spec.scaleMax, value)) / spec.scaleMax) * 100}%`;
  valueEl.textContent = spec.unit ? `You ${Math.round(value)} ${spec.unit}` : `You ${Math.round(value)}`;

  const status = compareRange(value, spec.compareMin, spec.compareMax, spec.openMax === true);
  if (status === 'on') {
    feedbackEl.textContent = '✓ On target';
    feedbackEl.dataset.state = 'on';
  } else if (status === 'below') {
    feedbackEl.textContent = spec.belowText;
    feedbackEl.dataset.state = 'adjust';
  } else {
    feedbackEl.textContent = spec.aboveText;
    feedbackEl.dataset.state = 'adjust';
  }
}

function renderTargets(els: Elements, state: ViewState, phase: WorkoutPhase): void {
  const [cadenceLow, cadenceHigh] = rpmBand(phase, 130);
  updateTarget(
    els.programCadenceTarget,
    els.programCadenceBand,
    els.programCadenceMarker,
    els.programCadenceValue,
    els.programCadenceFeedback,
    {
      value: state.bike?.instantaneousCadence,
      bandMin: cadenceLow,
      bandMax: cadenceHigh,
      compareMin: phase.rpm[0],
      compareMax: phase.rpm[1],
      openMax: phase.rpmOpenMax,
      scaleMax: 130,
      label: formatRpm(phase),
      unit: 'rpm',
      belowText: '↑ Pedal faster',
      aboveText: '↓ Ease off',
    },
  );

  const [resistanceLow, resistanceHigh] = resistanceBand(phase);
  updateTarget(
    els.programResistanceTarget,
    els.programResistanceBand,
    els.programResistanceMarker,
    els.programResistanceValue,
    els.programResistanceFeedback,
    {
      value: state.bike?.resistanceLevel,
      bandMin: resistanceLow,
      bandMax: resistanceHigh,
      compareMin: resistanceLow,
      compareMax: resistanceHigh,
      scaleMax: 100,
      label: `${resistanceLow}–${resistanceHigh} · effort ${formatEffort(phase)}`,
      unit: '',
      belowText: '↑ Knob up',
      aboveText: '↓ Knob down',
    },
  );
}

/** Update the phase/timer/progress copy in either surface. */
function fillProgramSummary(
  els: Elements,
  programView: ProgramView,
  surface: 'ride' | 'programs',
): void {
  const kindEl = surface === 'ride' ? els.programKind : els.programsKind;
  const titleEl = surface === 'ride' ? els.programPhaseTitle : els.programsPhaseTitle;
  const timerEl = surface === 'ride' ? els.programTimer : els.programsTimer;
  const totalEl = surface === 'ride' ? els.programTotal : els.programsTotal;
  const progressEl = surface === 'ride' ? els.programProgress : els.programsProgress;
  const focusEl = surface === 'ride' ? els.programFocus : els.programsFocus;
  const nextEl = surface === 'ride' ? els.programNext : els.programsNext;
  const stateNoteEl = surface === 'ride' ? els.programStateNote : els.programsStateNote;
  const pauseEl = surface === 'ride' ? els.programPause : els.programsPause;
  const stopEl = surface === 'ride' ? els.programStop : els.programsStop;

  if (programView.status === 'finished') {
    kindEl.hidden = true;
    kindEl.textContent = 'Complete';
    titleEl.textContent = 'Program complete';
    timerEl.textContent = '0:00';
    totalEl.textContent = `${formatDuration(programView.total)} done`;
    progressEl.style.width = '100%';
    focusEl.textContent = 'Nice work. Session totals are shown in the finish card.';
    stateNoteEl.textContent = '';
    nextEl.textContent = '';
    if (surface === 'programs') els.programsTargetsText.textContent = '';
    pauseEl.disabled = true;
    pauseEl.textContent = 'Pause';
    stopEl.textContent = 'Done';
    return;
  }

  const position = programView.position;
  if (!position) return;

  const phase = position.phase;
  const [resistanceLow, resistanceHigh] = resistanceBand(phase);

  const kindLabel = PHASE_KIND_LABELS[phase.kind];
  kindEl.hidden = kindLabel === phase.title;
  kindEl.textContent = kindLabel;
  titleEl.textContent = phase.title;
  timerEl.textContent = formatDuration(Math.max(0, Math.ceil(position.phaseRemaining)));
  totalEl.textContent = `${formatDuration(Math.max(0, Math.ceil(position.totalRemaining)))} left`;
  progressEl.style.width = `${Math.min(100, Math.max(0, (position.phaseElapsed / phase.durationSec) * 100))}%`;
  focusEl.textContent = phase.focus;
  stateNoteEl.textContent =
    programView.status === 'auto-paused'
      ? 'Paused — start pedaling to resume'
      : programView.status === 'manual-paused'
        ? 'Paused'
        : '';
  nextEl.textContent = programView.next
    ? `Next up: ${programView.next.title} · ${formatRpm(programView.next)}`
    : 'Next up: finish';

  if (surface === 'programs') {
    els.programsTargetsText.textContent = `Target ${formatRpm(phase)} · effort ${formatEffort(phase)} · resistance ${resistanceLow}–${resistanceHigh}`;
  }

  const paused = programView.status === 'auto-paused' || programView.status === 'manual-paused';
  pauseEl.textContent = paused ? 'Resume' : 'Pause';
  pauseEl.disabled = programView.status === 'arming';
  stopEl.textContent = 'Stop';
}

function renderProgram(els: Elements, state: ViewState): void {
  const programView = state.program ?? null;
  const active = programView !== null && programView.status !== 'idle';
  const riding = state.mode === 'ride';

  els.programStart.disabled = active;
  els.programActive.hidden = !active;

  const position = programView?.position ?? null;
  for (let index = 0; index < timelineSegments.length; index += 1) {
    const isActive = active && position?.index === index;
    timelineSegments[index].classList.toggle('active', isActive);
    planRows[index]?.classList.toggle('active', isActive);
  }

  const status = programView?.status;
  const live = active && (status === 'running' || status === 'auto-paused' || status === 'manual-paused');

  els.programBanner.hidden = !riding || !live;
  els.programTargets.hidden = !riding || !live;
  els.programCountdown.hidden = !riding || !active || status !== 'arming';
  els.programTransition.hidden = !riding || !active || status !== 'running' || !programView?.showTransition;
  els.programFinish.hidden = !riding || !active || status !== 'finished';

  if (!programView || !active) {
    lastAnnouncedPhase = '';
    lastAnnouncedStatus = '';
    els.programLive.textContent = '';
    return;
  }

  fillProgramSummary(els, programView, 'programs');

  if (riding && live && position) {
    fillProgramSummary(els, programView, 'ride');
    renderTargets(els, state, position.phase);
  }

  if (status === 'arming') {
    els.programCountdownNumber.textContent = String(Math.max(1, Math.ceil(programView.countdownRemaining)));
    els.programCountdownNote.textContent = programView.waitingForActivity
      ? 'Start pedaling to begin'
      : 'Starting in…';
    els.programCountdownPhase.textContent = position
      ? `${programView.program.name} · ${position.phase.title} · ${formatRpm(position.phase)}`
      : '';
  }

  if (status === 'running' && programView.showTransition && position) {
    const [resistanceLow, resistanceHigh] = resistanceBand(position.phase);
    els.programTransitionTitle.textContent = position.phase.title;
    els.programTransitionTargets.textContent = `${formatRpm(position.phase)} · effort ${formatEffort(position.phase)} · resistance ${resistanceLow}–${resistanceHigh}`;
  }

  if (status === 'finished') {
    els.programFinishTitle.textContent = programView.program.name;
    const distance = formatDistance(state.bike?.totalDistance);
    const distanceText = distance.value === '—' ? '—' : `${distance.value} ${distance.unit}`;
    const calories =
      state.bike?.totalEnergy === undefined ? '—' : `${Math.round(state.bike.totalEnergy)} kcal`;
    els.programFinishStats.textContent = `${formatDuration(programView.total)} · ${distanceText} · ${calories}`;
  }

  // Only phase changes and GO are announced; the ticking timer is silent.
  if (status === 'running' && position) {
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
  setValue(els.rideCadence, integer(bike?.instantaneousCadence));
  setValue(els.rideSpeed, oneDecimal(bike?.instantaneousSpeed));
  setValue(els.rideDistance, distance.value);
  els.rideDistanceUnit.textContent = distance.unit;
  setValue(els.rideElapsed, bike?.elapsedTime === undefined ? '—' : formatDuration(bike.elapsedTime));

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
    els.connectButton.textContent = 'Unavailable';
    els.connectButton.disabled = true;
    return;
  }

  if (state.simulated) {
    els.connectButton.textContent = 'Connect';
    els.connectButton.disabled = false;
    return;
  }

  els.connectButton.disabled = state.connection === 'connecting';
  if (state.connection === 'connecting') {
    els.connectButton.textContent = 'Connecting…';
  } else if (state.connection === 'connected') {
    els.connectButton.textContent = 'Disconnect';
  } else {
    els.connectButton.textContent = hasSavedDevice() ? 'Reconnect' : 'Connect';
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
