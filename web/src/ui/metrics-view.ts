import { formatDuration } from '../../../src/format/duration';
import { setValue } from './dom';
import type { MetricsElements } from './elements';
import {
  displayedDistance,
  formatDistance,
  integer,
  oneDecimal,
} from './format';
import type { ViewState } from './types';

/** Metrics-tab telemetry tiles. */
export function renderMetrics(
  els: MetricsElements,
  state: ViewState,
): void {
  const bike = state.bike;
  els.profileName.textContent = state.activeProfile?.name ?? 'No profile selected';
  els.maxHr.textContent = String(state.maxHeartRate);
  setValue(els.power, integer(bike?.instantaneousPower));
  setValue(els.cadence, integer(bike?.instantaneousCadence));
  setValue(els.speed, oneDecimal(bike?.instantaneousSpeed));
  setValue(els.resistance, integer(bike?.resistanceLevel));

  const resistance = bike?.resistanceLevel;
  const percent =
    resistance === undefined ? 0 : Math.max(0, Math.min(100, resistance));
  els.resistanceFill.style.width = `${percent}%`;
  els.resistanceMeter.setAttribute(
    'aria-valuenow',
    String(Math.round(percent)),
  );

  setValue(
    els.elapsed,
    bike?.elapsedTime === undefined
      ? '—'
      : formatDuration(bike.elapsedTime),
  );

  const distance = formatDistance(displayedDistance(state));
  setValue(els.distance, distance.value);
  els.distanceUnit.textContent = distance.unit;
  setValue(els.calories, integer(bike?.totalEnergy));
}
