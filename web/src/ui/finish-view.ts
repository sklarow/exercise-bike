import { isDistanceProgram } from '../../../src/domain/workout';
import { formatDuration } from '../../../src/format/duration';
import type { WorkoutSessionView as ProgramView } from '../../../src/services/workout-session';
import type { ProgramElements } from './elements';
import {
  formatDistance,
  programLengthLabel,
} from './format';
import { scoreGrade } from './programs/presenter';
import type { ViewState } from './types';

/** Program-complete overlay. Focus moves to Done when the result appears. */
export function renderFinish(
  els: ProgramElements,
  state: ViewState,
  programView: ProgramView | null,
  active: boolean,
  riding: boolean,
): void {
  const wasHidden = els.programFinish.hidden;
  const visible =
    riding && active && programView?.status === 'finished';
  els.programFinish.hidden = !visible;
  if (!visible || !programView) return;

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
    els.finishScoreRing.style.setProperty(
      'stroke-dashoffset',
      String(100 - scoreValue),
    );
  }

  // Freeze the finish numbers at the moment the program completed; the
  // rider may keep pedaling while reading the result.
  const finish = state.programFinish;
  const distance = formatDistance(finish?.distance);
  const distanceText =
    distance.value === '—' ? '—' : `${distance.value} ${distance.unit}`;
  const calories =
    finish?.energy === undefined
      ? '—'
      : `${Math.round(finish.energy)} kcal`;
  els.programFinishStats.textContent = `${distanceText} · ${calories}`;

  if (wasHidden) els.programFinishDone.focus();
}
