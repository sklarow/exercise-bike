import {
  PROGRAMS,
  isDistancePhase,
  isDistanceProgram,
  phaseLength,
  type WorkoutPhase,
  type WorkoutProgram,
} from '../../../src/domain/workout';
import { formatDuration } from '../../../src/format/duration';
import {
  formatEffort,
  formatResistanceTarget,
  formatRpm,
} from '../../../src/format/workout';
import type { WorkoutSessionView as ProgramView } from '../../../src/services/workout-session';
import type {
  AppElements,
  ProgramElements,
  RideElements,
  ShellElements,
} from './elements';
import {
  formatProgramRange,
  programResistanceBounds,
  programSummary,
} from './format';
import { programPanelModel } from './programs/presenter';
import { renderFinish } from './finish-view';
import { renderRideDashboard } from './ride-view';
import type { ViewState } from './types';

/* Programs --------------------------------------------------------------- */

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

function buildProgramCards(els: ProgramElements): void {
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

function showPhaseDetail(els: ProgramElements, index: number): void {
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

function closePhaseDetail(els: ProgramElements): void {
  els.programPhaseDetail.hidden = true;
  els.programTimelineHint.hidden = false;
  for (const segment of timelineSegments) {
    segment.classList.remove('selected');
    segment.setAttribute('aria-pressed', 'false');
  }
}

/** Collapse any tapped phase detail (e.g. when a program starts). */
export function resetProgramDetails(els: ProgramElements): void {
  closePhaseDetail(els);
}

function buildProgramTimelineAndPlan(
  els: ProgramElements,
  program: WorkoutProgram,
): void {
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
export function populateProgramModal(
  els: ProgramElements,
  program: WorkoutProgram,
): void {
  selectedProgram = program;
  const summary = programSummary(program);
  els.programModalTitle.textContent = program.name;
  els.programModalSub.textContent = summary.subtitle;
  els.programModalDesc.textContent = program.description;
  buildProgramTimelineAndPlan(els, program);
}

/** Build the program cards and bind the shared phase-detail close control. */
export function initProgramUI(els: ProgramElements): void {
  buildProgramCards(els);
  els.programPhaseDetail.hidden = true;
  els.programPhaseDetailClose.onclick = () => {
    closePhaseDetail(els);
  };
}

/** Programs tab live panel; the ride has its own cockpit. */
function fillProgramsSummary(
  els: ProgramElements,
  programView: ProgramView,
): void {
  const model = programPanelModel(programView);
  if (!model) return;

  els.programsMeta.textContent = model.meta;
  els.programsKind.hidden = model.kindHidden;
  els.programsKind.textContent = model.kind;
  els.programsPhaseTitle.textContent = model.phaseTitle;
  els.programsTimer.textContent = model.timer;
  els.programsTotal.textContent = model.total;
  els.programsProgress.style.width = `${model.progressPercent}%`;
  els.programsStateNote.textContent = model.stateNote;
  els.programsTargetsText.textContent = model.targetsText;
  els.programsNext.textContent = model.nextText;
  els.programsPause.disabled = model.pauseDisabled;
  els.programsPause.dataset.state = model.pauseState;
  els.programsPause.setAttribute('aria-label', model.pauseLabel);
  els.programsStop.dataset.state = model.stopState;
  els.programsStop.setAttribute('aria-label', model.stopLabel);
}

type ProgramRenderElements = Pick<
  AppElements,
  'programs' | 'ride' | 'shell'
>;

export function renderProgram(
  els: ProgramRenderElements,
  state: ViewState,
): void {
  const programView = state.program ?? null;
  const active = programView !== null && programView.status !== 'idle';
  const riding = state.mode === 'ride';
  const status = programView?.status;

  for (const button of els.programs.programGrid.querySelectorAll<HTMLButtonElement>(
    '.program-start-button',
  )) {
    button.disabled = active;
  }
  els.programs.programModalStart.disabled = active;
  els.programs.programActive.hidden = !active;

  const position = programView?.position ?? null;
  const activeIndex = status === 'arming' ? 0 : position?.index;
  const modalProgramIsActive =
    active && selectedProgram !== undefined && programView?.program.id === selectedProgram.id;
  for (let index = 0; index < timelineSegments.length; index += 1) {
    const isActive = modalProgramIsActive && activeIndex === index;
    timelineSegments[index].classList.toggle('active', isActive);
    planRows[index]?.classList.toggle('active', isActive);
  }

  renderFinish(els.programs, state, programView, active, riding);

  if (active && programView) fillProgramsSummary(els.programs, programView);
  if (riding) renderRideDashboard(els.ride, state, programView, active);
  else els.ride.ridePhaseTop.hidden = true;

  if (!programView || !active) {
    lastAnnouncedPhase = '';
    lastAnnouncedStatus = '';
    els.shell.programLive.textContent = '';
    return;
  }

  // Only phase changes and GO are announced; the ticking timer is silent.
  const distanceProgram = isDistanceProgram(programView.program);
  if (status === 'arming') {
    if (lastAnnouncedStatus !== 'arming') {
      const firstPhase = programView.program.phases[0];
      els.shell.programLive.textContent = firstPhase
        ? isDistancePhase(firstPhase)
          ? `Initial adjustment. Get ready for ${firstPhase.title}.`
          : `Initial adjustment. Get ready for ${firstPhase.title}, ${formatRpm(firstPhase)}.`
        : 'Initial adjustment. Get ready.';
      lastAnnouncedPhase = '';
    }
  } else if (status === 'running' && position) {
    const phaseKey = `${programView.program.id}:${position.index}`;
    if (lastAnnouncedStatus !== 'running') {
      els.shell.programLive.textContent = isDistancePhase(position.phase)
        ? `Go. ${position.phase.title}.`
        : `Go. ${position.phase.title}, ${formatRpm(position.phase)}.`;
      lastAnnouncedPhase = phaseKey;
    } else if (phaseKey !== lastAnnouncedPhase) {
      els.shell.programLive.textContent = isDistancePhase(position.phase)
        ? `${position.phase.title}.`
        : `${position.phase.title}. ${formatRpm(position.phase)}, effort ${formatEffort(position.phase)}.`;
      lastAnnouncedPhase = phaseKey;
    }
  } else if (status === 'finished' && lastAnnouncedStatus !== 'finished') {
    els.shell.programLive.textContent = distanceProgram
      ? `${programView.program.name} complete in ${formatDuration(programView.elapsed)}.`
      : `${programView.program.name} complete.`;
  }

  lastAnnouncedStatus = status ?? '';
}

