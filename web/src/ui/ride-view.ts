import { WORKOUT_CONFIG } from '../../../src/config/workout.config';
import { heartRateZone } from '../../../src/domain/metrics/heart-rate';
import {
  DISTANCE_FREE_WINDOW_M,
  isDistancePhase,
  isDistanceProgram,
  programLength,
} from '../../../src/domain/workout';
import { formatDuration } from '../../../src/format/duration';
import { compareRange } from '../../../src/format/range';
import { formatResistanceTarget } from '../../../src/format/workout';
import type { WorkoutSessionView as ProgramView } from '../../../src/services/workout-session';
import { heartRateColor } from '../theme/zone-colors';
import { setValue } from './dom';
import type { RideElements } from './elements';
import { resolveHeartRate } from './heart-rate';
import {
  displayedDistance,
  formatDistance,
  formatProgramAmount,
  formatProgramValue,
  integer,
  oneDecimal,
  programResistanceBounds,
} from './format';
import { formatMovePoints, todayRingModel } from './dashboard/presenter';
import type { ViewState } from './types';


/** Ride HUD summary tiles (power, speed, distance, calories). */
export function renderRideSummary(
  els: RideElements,
  state: ViewState,
): void {
  const bike = state.bike;
  const distance = formatDistance(displayedDistance(state));
  setValue(els.ridePower, integer(bike?.instantaneousPower));
  setValue(els.rideSpeed, oneDecimal(bike?.instantaneousSpeed));
  setValue(els.rideDistance, distance.value);
  els.rideDistanceUnit.textContent = distance.unit;
  setValue(els.rideCalories, integer(bike?.totalEnergy));
}

interface RideTarget {
  min: number;
  max: number;
  openMax?: boolean;
  below: string;
  above: string;
}

function setRideTimeAmount(
  els: RideElements,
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
export function renderRideDashboard(
  els: RideElements,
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
  els.rideEnd.hidden = !showReset;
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

  const todayPoints = state.dashboard?.summary.today.points ?? 0;
  const moveRing = todayRingModel(todayPoints);
  els.rideMovePoints.textContent = formatMovePoints(moveRing.points);
  els.rideMoveFill.style.width = `${moveRing.percent}%`;
  els.rideMoveSession.textContent =
    state.move && state.move.points > 0
      ? `+${formatMovePoints(state.move.points)} this ride`
      : '';
  els.rideMove.classList.toggle('goal', moveRing.reached);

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

  const { bpm: heartRate } = resolveHeartRate(state);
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

