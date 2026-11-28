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
  rideSpeed: HTMLElement;
  rideDistance: HTMLElement;
  rideDistanceUnit: HTMLElement;
  rideCalories: HTMLElement;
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

  rideCockpit: HTMLElement;
  cockpitProgram: HTMLElement;
  cockpitPhase: HTMLElement;
  cockpitStateNote: HTMLElement;
  cockpitControls: HTMLElement;
  cockpitCadence: HTMLElement;
  cockpitCadenceValue: HTMLElement;
  cockpitCadenceGoal: HTMLElement;
  cockpitCadenceFeedback: HTMLElement;
  cockpitResistance: HTMLElement;
  cockpitResistanceValue: HTMLElement;
  cockpitResistanceGoal: HTMLElement;
  cockpitResistanceFeedback: HTMLElement;
  cockpitHr: HTMLElement;
  cockpitHrValue: HTMLElement;
  cockpitHrZone: HTMLElement;
  cockpitHrDot: HTMLElement;
  cockpitTime: HTMLElement;
  cockpitTimeLabel: HTMLElement;
  cockpitTimeValue: HTMLElement;
  cockpitTimeSub: HTMLElement;
  cockpitFooter: HTMLElement;
  programPause: HTMLButtonElement;
  programStop: HTMLButtonElement;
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
    rideSpeed: byId('ride-speed'),
    rideDistance: byId('ride-distance'),
    rideDistanceUnit: byId('ride-distance-unit'),
    rideCalories: byId('ride-calories'),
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

    rideCockpit: byId('ride-cockpit'),
    cockpitProgram: byId('cockpit-program'),
    cockpitPhase: byId('cockpit-phase'),
    cockpitStateNote: byId('cockpit-state-note'),
    cockpitControls: byId('cockpit-controls'),
    cockpitCadence: byId('cockpit-cadence'),
    cockpitCadenceValue: byId('cockpit-cadence-value'),
    cockpitCadenceGoal: byId('cockpit-cadence-goal'),
    cockpitCadenceFeedback: byId('cockpit-cadence-feedback'),
    cockpitResistance: byId('cockpit-resistance'),
    cockpitResistanceValue: byId('cockpit-resistance-value'),
    cockpitResistanceGoal: byId('cockpit-resistance-goal'),
    cockpitResistanceFeedback: byId('cockpit-resistance-feedback'),
    cockpitHr: byId('cockpit-hr'),
    cockpitHrValue: byId('cockpit-hr-value'),
    cockpitHrZone: byId('cockpit-hr-zone'),
    cockpitHrDot: byId('cockpit-hr-dot'),
    cockpitTime: byId('cockpit-time'),
    cockpitTimeLabel: byId('cockpit-time-label'),
    cockpitTimeValue: byId('cockpit-time-value'),
    cockpitTimeSub: byId('cockpit-time-sub'),
    cockpitFooter: byId('cockpit-footer'),
    programPause: byId<HTMLButtonElement>('program-pause'),
    programStop: byId<HTMLButtonElement>('program-stop'),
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

  const metaItems = [
    { value: PROGRAM_MINUTES, label: 'min' },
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

/** Programs tab live panel; the ride has its own cockpit. */
function fillProgramsSummary(els: Elements, programView: ProgramView): void {
  if (programView.status === 'finished') {
    els.programsKind.hidden = true;
    els.programsKind.textContent = 'Complete';
    els.programsPhaseTitle.textContent = 'Program complete';
    els.programsTimer.textContent = '0:00';
    els.programsTotal.textContent = `${formatDuration(programView.total)} done`;
    els.programsProgress.style.width = '100%';
    els.programsFocus.textContent = 'Nice work. Session totals are shown in the finish card.';
    els.programsStateNote.textContent = '';
    els.programsTargetsText.textContent = '';
    els.programsNext.textContent = '';
    els.programsPause.disabled = true;
    els.programsPause.textContent = 'Pause';
    els.programsStop.textContent = 'Done';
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
  els.programsFocus.textContent = phase.focus;
  els.programsStateNote.textContent = pauseNote(programView);
  els.programsNext.textContent = nextLabel(programView);
  els.programsTargetsText.textContent = `Target ${formatRpm(phase)} · effort ${formatEffort(phase)} · resistance ${resistanceLow}–${resistanceHigh}`;

  const paused = programView.status === 'auto-paused' || programView.status === 'manual-paused';
  els.programsPause.textContent = paused ? 'Resume' : 'Pause';
  els.programsPause.disabled = programView.status === 'arming';
  els.programsStop.textContent = 'Stop';
}

interface CockpitTarget {
  value: number | undefined;
  goal: string;
  compareMin: number;
  compareMax: number;
  openMax?: boolean;
  belowText: string;
  aboveText: string;
}

function renderCockpitTarget(
  tile: HTMLElement,
  valueEl: HTMLElement,
  goalEl: HTMLElement,
  feedbackEl: HTMLElement,
  target: CockpitTarget,
): void {
  setValue(valueEl, integer(target.value));
  goalEl.textContent = target.goal;

  const value = target.value;
  if (value === undefined || !Number.isFinite(value)) {
    feedbackEl.textContent = '';
    tile.dataset.state = '';
    return;
  }

  const status = compareRange(value, target.compareMin, target.compareMax, target.openMax === true);
  if (status === 'on') {
    feedbackEl.textContent = '✓ On target';
    tile.dataset.state = 'on';
  } else if (status === 'below') {
    feedbackEl.textContent = target.belowText;
    tile.dataset.state = 'off';
  } else {
    feedbackEl.textContent = target.aboveText;
    tile.dataset.state = 'off';
  }
}

/** Ride cockpit: four hero metrics plus program header. Runs in free ride too. */
function renderCockpit(
  els: Elements,
  state: ViewState,
  programView: ProgramView | null,
  active: boolean,
): void {
  const status = programView?.status;
  const position = active ? (programView?.position ?? null) : null;
  const phase = position?.phase;
  const cadence = state.bike?.instantaneousCadence;
  const resistance = state.bike?.resistanceLevel;

  els.cockpitProgram.hidden = !active;
  els.cockpitProgram.textContent = active ? PROGRAM_META_LINE : '';
  els.cockpitPhase.textContent =
    status === 'finished' ? 'Program complete' : phase ? phase.title : 'Free ride';

  const showControls = active && status !== 'arming' && status !== 'finished';
  els.cockpitControls.hidden = !showControls;
  if (showControls && programView) {
    const paused = status === 'auto-paused' || status === 'manual-paused';
    els.programPause.textContent = paused ? 'Resume' : 'Pause';
    els.programPause.disabled = false;
    els.programStop.textContent = 'Stop';
  }

  const note = active && programView ? pauseNote(programView) : '';
  els.cockpitStateNote.textContent = note;
  els.cockpitStateNote.hidden = note === '';

  if (active && phase) {
    renderCockpitTarget(
      els.cockpitCadence,
      els.cockpitCadenceValue,
      els.cockpitCadenceGoal,
      els.cockpitCadenceFeedback,
      {
        value: cadence,
        goal: `Goal ${formatRpm(phase)}`,
        compareMin: phase.rpm[0],
        compareMax: phase.rpm[1],
        openMax: phase.rpmOpenMax,
        belowText: '↑ Pedal faster',
        aboveText: '↓ Ease off',
      },
    );

    const [resistanceLow, resistanceHigh] = resistanceBand(phase);
    renderCockpitTarget(
      els.cockpitResistance,
      els.cockpitResistanceValue,
      els.cockpitResistanceGoal,
      els.cockpitResistanceFeedback,
      {
        value: resistance,
        goal: `Goal ${resistanceLow}–${resistanceHigh} · effort ${formatEffort(phase)}`,
        compareMin: resistanceLow,
        compareMax: resistanceHigh,
        belowText: '↑ Knob up',
        aboveText: '↓ Knob down',
      },
    );
  } else {
    setValue(els.cockpitCadenceValue, integer(cadence));
    els.cockpitCadence.dataset.state = '';
    els.cockpitCadenceGoal.textContent = '';
    els.cockpitCadenceFeedback.textContent = '';

    setValue(els.cockpitResistanceValue, integer(resistance));
    els.cockpitResistance.dataset.state = '';
    els.cockpitResistanceGoal.textContent = '';
    els.cockpitResistanceFeedback.textContent = '';
  }

  const heartRate = state.bike?.heartRate;
  const maxHr = maxHeartRate(loadAge());
  if (heartRate === undefined || !Number.isFinite(heartRate)) {
    setValue(els.cockpitHrValue, '—');
    els.cockpitHrZone.textContent = 'No heart rate';
    els.cockpitHrDot.style.background = 'var(--ink-muted)';
  } else {
    setValue(els.cockpitHrValue, integer(heartRate));
    const zone = heartRateZone(heartRate, maxHr);
    const [zoneLow, zoneHigh] = heartRateZoneRange(zone, maxHr);
    els.cockpitHrZone.textContent =
      zone === 0
        ? `Below zone 1 · under ${Math.round(maxHr * 0.5)} bpm`
        : `Zone ${zone} · ${zoneLow}–${zoneHigh} bpm`;
    els.cockpitHrDot.style.background = heartRateZoneColor(heartRate, maxHr);
  }

  if (active && (status === 'finished' || !position)) {
    els.cockpitTimeLabel.textContent = 'Complete';
    setValue(els.cockpitTimeValue, '0:00');
    els.cockpitTimeSub.textContent = `${formatDuration(programView?.total ?? 0)} done`;
  } else if (active && position) {
    els.cockpitTimeLabel.textContent = 'Phase left';
    setValue(els.cockpitTimeValue, formatDuration(Math.max(0, Math.ceil(position.phaseRemaining))));
    els.cockpitTimeSub.textContent = `${formatDuration(
      Math.max(0, Math.ceil(position.totalRemaining)),
    )} workout left`;
  } else {
    els.cockpitTimeLabel.textContent = 'Elapsed';
    const elapsed = state.bike?.elapsedTime;
    setValue(els.cockpitTimeValue, elapsed === undefined ? '—' : formatDuration(elapsed));
    els.cockpitTimeSub.textContent = elapsed === undefined ? '' : 'Free ride';
  }

  if (active && position) {
    els.cockpitFooter.hidden = false;
    els.programFocus.textContent = position.phase.focus;
    els.programNext.textContent = programView?.next
      ? `Next: ${programView.next.title} · ${formatRpm(programView.next)}`
      : 'Next: finish';
  } else {
    els.cockpitFooter.hidden = true;
    els.programFocus.textContent = '';
    els.programNext.textContent = '';
  }
}

function renderProgram(els: Elements, state: ViewState): void {
  const programView = state.program ?? null;
  const active = programView !== null && programView.status !== 'idle';
  const riding = state.mode === 'ride';
  const status = programView?.status;

  els.programStart.disabled = active;
  els.programActive.hidden = !active;
  els.rideCockpit.hidden = !riding;

  const position = programView?.position ?? null;
  for (let index = 0; index < timelineSegments.length; index += 1) {
    const isActive = active && position?.index === index;
    timelineSegments[index].classList.toggle('active', isActive);
    planRows[index]?.classList.toggle('active', isActive);
  }

  els.programCountdown.hidden = !riding || !active || status !== 'arming';
  els.programTransition.hidden = !riding || !active || status !== 'running' || !programView?.showTransition;
  els.programFinish.hidden = !riding || !active || status !== 'finished';

  if (active && programView) fillProgramsSummary(els, programView);
  if (riding) renderCockpit(els, state, programView, active);

  if (!programView || !active) {
    lastAnnouncedPhase = '';
    lastAnnouncedStatus = '';
    els.programLive.textContent = '';
    return;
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
