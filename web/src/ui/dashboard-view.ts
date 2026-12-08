import { initialsForName } from '../../../src/domain/profile/schema';
import type { DashboardElements } from './elements';
import {
  chartModel,
  dayDetailModel,
  formatActiveTime,
  formatMovePoints,
  kpiModel,
  recentWorkoutModels,
  todayRingModel,
  vibeClass,
  weightReminderModel,
  type ChartDayModel,
} from './dashboard/presenter';
import type { ViewState } from './types';

let chartDays: ChartDayModel[] = [];
let selectedDayKey = '';
let chartSignature = '';
let recentExpanded = false;
let lastState: ViewState | undefined;

export function renderDashboard(
  els: DashboardElements,
  state: ViewState,
): void {
  if (els.dashboardView.hidden) return;
  lastState = state;
  const dashboard = state.dashboard;
  const profile = state.activeProfile;

  els.greeting.textContent = profile ? `Hi, ${profile.name}` : 'Dashboard';
  els.avatar.textContent = profile ? initialsForName(profile.name) : '—';
  els.avatar.className = profile
    ? `profile-avatar ${vibeClass(profile.vibeTheme)}`
    : 'profile-avatar';

  const bikeConnected = state.connection === 'connected';
  els.bikeChip.dataset.state = state.connection;
  els.bikeText.textContent = bikeConnected
    ? 'Bike connected'
    : state.connection === 'connecting'
      ? 'Connecting bike'
      : profile?.devices.bikeId
        ? 'Bike saved'
        : 'No bike';

  const hrSkipped =
    state.strap?.skipped === true ||
    profile?.heartRatePreference === 'skip';
  const hrConnected = state.strap?.connection === 'connected';
  els.hrChip.dataset.state = hrSkipped
    ? 'skipped'
    : hrConnected
      ? 'connected'
      : 'disconnected';
  els.hrText.textContent = hrSkipped
    ? 'No HR monitor'
    : hrConnected
      ? 'HR connected'
      : 'HR off';

  if (!dashboard) return;

  els.savedMessage.hidden = !dashboard.savedMessage;
  els.savedMessage.textContent = dashboard.savedMessage ?? '';

  const ring = todayRingModel(dashboard.summary.today.points);
  els.ringValue.style.strokeDashoffset = String(ring.dashOffset);
  els.ring.setAttribute('aria-valuenow', String(ring.ariaNow));
  els.ring.setAttribute('aria-valuetext', ring.valueText);
  els.ringPoints.textContent = formatMovePoints(ring.points);
  els.ringGoal.textContent = `of ${ring.goal}`;
  els.overflow.hidden = ring.overflow === 0;
  els.overflow.textContent = ring.overflow > 0 ? `+${formatMovePoints(ring.overflow)}` : '';
  els.ringNote.textContent = ring.reached
    ? `${formatMovePoints(ring.overflow)} past goal`
    : `${formatMovePoints(ring.goal - ring.points)} to goal`;
  els.todayActive.textContent = `${formatActiveTime(dashboard.summary.today.activeSeconds)} active`;
  els.todayWorkouts.textContent =
    dashboard.summary.today.workouts === 1
      ? '1 workout'
      : `${dashboard.summary.today.workouts} workouts`;

  if (profile) {
    const reminder = weightReminderModel(profile, Date.now());
    els.weightBanner.hidden = !dashboard.weightDue;
    els.weightBannerDetail.textContent = reminder.detail;
    if (document.activeElement !== els.weightInput) {
      els.weightInput.value =
        profile.weightKg === undefined ? '' : String(profile.weightKg);
    }
  } else {
    els.weightBanner.hidden = true;
  }

  const chart = chartModel(dashboard.summary.days, dashboard.summary.todayKey);
  chartDays = chart.days;
  if (selectedDayKey === '' || !chartDays.some((day) => day.dateKey === selectedDayKey)) {
    selectedDayKey = dashboard.summary.todayKey;
  }
  // Rebuilding the bars on every telemetry tick would drop keyboard focus and
  // make the chart unusable, so only replace them when their data changes.
  const nextSignature = `${dashboard.summary.todayKey}|${chartDays
    .map((day) => `${day.dateKey}:${day.points}`)
    .join(',')}`;
  if (nextSignature !== chartSignature) {
    chartSignature = nextSignature;
    els.chartGoalLine.style.bottom = `${chart.goalPercent}%`;
    els.chartGoalLabel.textContent = '100 goal';
    const bars = chartDays.map((day) => {
      const bar = document.createElement('button');
      bar.type = 'button';
      bar.className = `dashboard-bar${day.isToday ? ' today' : ''}${
        day.dateKey === selectedDayKey ? ' selected' : ''
      }`;
      bar.dataset.dayKey = day.dateKey;
      bar.style.height = `${Math.max(2, day.heightPercent)}%`;
      bar.tabIndex = day.dateKey === selectedDayKey ? 0 : -1;
      bar.setAttribute('aria-pressed', String(day.dateKey === selectedDayKey));
      bar.setAttribute('aria-label', day.ariaLabel);
      bar.title = day.ariaLabel;
      return bar;
    });
    els.chart.replaceChildren(els.chartGoalLine, ...bars);
  }
  updateSelectedDetail(els);
  els.chartTotal.textContent = formatMovePoints(dashboard.summary.points30);
  els.chartStart.textContent = chartDays[0]?.shortLabel ?? '';
  els.chartMid.textContent = chartDays[Math.floor(chartDays.length / 2)]?.shortLabel ?? '';
  els.chartEnd.textContent = 'Today';

  const kpis = kpiModel(dashboard.summary);
  els.kpiStreak.textContent = kpis.streak;
  els.kpiPoints.textContent = kpis.points;
  els.kpiActive.textContent = kpis.active;
  els.kpiRides.textContent = kpis.rides;

  const programStatus = state.program?.status;
  const programRunning =
    programStatus === 'arming' ||
    programStatus === 'running' ||
    programStatus === 'auto-paused' ||
    programStatus === 'manual-paused';
  els.freeRide.hidden = programRunning;
  els.chooseProgram.hidden = programRunning;
  els.resumeProgram.hidden = !programRunning;

  const rows = recentWorkoutModels(dashboard.recent, dashboard.summary.todayKey);
  const visible = recentExpanded ? rows : rows.slice(0, 3);
  els.recentList.replaceChildren(
    ...visible.map((row) => {
      const item = document.createElement('div');
      item.className = 'dashboard-recent-row';
      const when = document.createElement('span');
      when.className = 'dashboard-recent-when';
      when.textContent = `${row.dateLabel} · ${row.timeLabel}`;
      const name = document.createElement('span');
      name.className = 'dashboard-recent-name';
      name.textContent = row.name;
      if (row.stoppedEarly) {
        const badge = document.createElement('span');
        badge.className = 'dashboard-stopped';
        badge.textContent = 'Stopped early';
        name.append(badge);
      }
      const points = document.createElement('b');
      points.textContent = row.points;
      const duration = document.createElement('span');
      duration.textContent = row.duration;
      const meta = document.createElement('span');
      meta.className = 'dashboard-recent-meta';
      meta.textContent = row.meta;
      item.append(when, name, points, duration, meta);
      return item;
    }),
  );
  if (rows.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'dashboard-empty';
    empty.textContent = 'No workouts yet. Start a free ride to earn your first Move Points.';
    els.recentList.append(empty);
  }
  els.historyButton.hidden = rows.length <= 3;
  els.historyButton.textContent = recentExpanded ? 'Show less' : 'View all';
}

function updateSelectedDetail(els: DashboardElements): void {
  const day = chartDays.find((candidate) => candidate.dateKey === selectedDayKey);
  if (!day) {
    els.chartDetail.textContent = 'No activity yet.';
    return;
  }
  const label = day.isToday ? 'Today' : day.label;
  els.chartDetail.textContent = `${label} · ${dayDetailModel(day)}`;
}

function selectDay(els: DashboardElements, dayKey: string): void {
  if (!chartDays.some((day) => day.dateKey === dayKey)) return;
  selectedDayKey = dayKey;
  for (const bar of els.chart.querySelectorAll<HTMLButtonElement>('[data-day-key]')) {
    const selected = bar.dataset.dayKey === dayKey;
    bar.classList.toggle('selected', selected);
    bar.tabIndex = selected ? 0 : -1;
    bar.setAttribute('aria-pressed', String(selected));
  }
  updateSelectedDetail(els);
}

export function initDashboardUI(els: DashboardElements): void {
  els.chart.addEventListener('click', (event) => {
    const target =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-day-key]')
        : null;
    if (target?.dataset.dayKey) selectDay(els, target.dataset.dayKey);
  });
  els.chart.addEventListener('focusin', (event) => {
    const target =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-day-key]')
        : null;
    if (target?.dataset.dayKey) selectDay(els, target.dataset.dayKey);
  });
  els.chart.addEventListener('keydown', (event) => {
    if (
      !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)
    ) {
      return;
    }
    const target =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-day-key]')
        : null;
    if (!target?.dataset.dayKey) return;
    const index = chartDays.findIndex(
      (day) => day.dateKey === target.dataset.dayKey,
    );
    if (index < 0) return;
    event.preventDefault();
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? chartDays.length - 1
          : event.key === 'ArrowLeft'
            ? Math.max(0, index - 1)
            : Math.min(chartDays.length - 1, index + 1);
    const day = chartDays[next];
    selectDay(els, day.dateKey);
    const button = els.chart.querySelector<HTMLButtonElement>(
      `[data-day-key="${day.dateKey}"]`,
    );
    button?.focus();
  });
  els.historyButton.addEventListener('click', () => {
    recentExpanded = !recentExpanded;
    if (lastState) renderDashboard(els, lastState);
  });
}
