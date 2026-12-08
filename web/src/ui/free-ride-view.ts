import { formatDuration } from '../../../src/format/duration';
import type { FreeRideElements } from './elements';
import { formatDistance } from './format';
import { formatMovePoints } from './dashboard/presenter';
import type { ViewState } from './types';

export function renderFreeRideSummary(
  els: FreeRideElements,
  state: ViewState,
): void {
  const record = state.freeRideSummary;
  const visible = record !== undefined && state.mode === 'ride';
  const wasHidden = els.overlay.hidden;
  els.overlay.hidden = !visible;
  if (!visible || !record) return;

  const profile = state.activeProfile;
  els.title.textContent = 'Free ride';
  els.saved.textContent = profile
    ? `Saved to ${profile.name}'s history`
    : 'Workout saved to this profile';
  els.points.textContent = formatMovePoints(record.pointsEarned);
  els.duration.textContent = formatDuration(record.durationSeconds);
  if (record.distanceKm === undefined) {
    els.distance.textContent = '—';
  } else {
    const distance = formatDistance(record.distanceKm * 1000);
    els.distance.textContent = `${distance.value} ${distance.unit}`;
  }
  els.power.textContent =
    record.avgWatts === undefined
      ? '—'
      : `${Math.round(record.avgWatts)} W`;
  els.heartRate.textContent =
    record.avgBpm === undefined ? '—' : `${Math.round(record.avgBpm)} bpm`;
  if (wasHidden) els.done.focus();
}
