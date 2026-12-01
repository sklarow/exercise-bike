import type { AppElements } from './elements';
import { renderMetrics } from './metrics-view';
import { renderProgram } from './programs-view';
import { renderRideSummary } from './ride-view';
import { renderShell } from './shell-view';
import type { ViewState } from './types';

/** Top-level render pass: each view owns its own element registry. */
export function render(els: AppElements, state: ViewState): void {
  renderShell(els, state);
  renderMetrics(els.metrics, state);
  renderRideSummary(els.ride, state);
  renderProgram(els, state);
}
