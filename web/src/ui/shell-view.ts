import {
  MAX_AGE,
  MIN_AGE,
  maxHeartRate,
} from '../../../src/domain/metrics/heart-rate';
import type { ProfileService } from '../../../src/services/profile';
import type { ThemeController } from '../theme/controller';
import type {
  AppElements,
  MetricsElements,
  ShellElements,
} from './elements';
import type { ViewMode, ViewState } from './types';

export function initProfile(
  els: MetricsElements,
  profile: ProfileService,
  onMaxHeartRateChange: (maxHr: number) => void,
): void {
  const age = profile.getAge();
  els.ageInput.value = String(age);
  els.maxHr.textContent = String(maxHeartRate(age));

  els.ageInput.addEventListener('input', () => {
    const parsed = Number(els.ageInput.value);
    if (Number.isFinite(parsed) && parsed >= MIN_AGE && parsed <= MAX_AGE) {
      const maxHr = maxHeartRate(profile.setAge(parsed));
      els.maxHr.textContent = String(maxHr);
      onMaxHeartRateChange(maxHr);
    }
  });

  els.ageInput.addEventListener('blur', () => {
    const normalized = profile.setAge(Number(els.ageInput.value));
    const maxHr = maxHeartRate(normalized);
    els.ageInput.value = String(normalized);
    els.maxHr.textContent = String(maxHr);
    onMaxHeartRateChange(maxHr);
  });
}

export function applyMode(els: AppElements, mode: ViewMode): void {
  const riding = mode === 'ride';
  els.shell.app.dataset.mode = mode;
  els.metrics.metricsView.hidden = mode !== 'metrics';
  els.programs.programsView.hidden = mode !== 'programs';
  els.ride.rideHud.hidden = !riding;
  for (const tab of els.shell.viewTabs) {
    if (tab.dataset.view === mode) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  document.body.classList.toggle('riding', riding);
}

/** Shell connection/activity status and view visibility. */
export function renderShell(els: AppElements, state: ViewState): void {
  applyMode(els, state.mode);
  els.shell.app.dataset.connection = state.connection;

  const simulated = state.simulated === true;
  const connectionLabel = simulated
    ? 'Simulated'
    : state.connection === 'connected'
      ? 'Connected'
      : state.connection === 'connecting'
        ? 'Connecting…'
        : 'Disconnected';
  els.shell.connectionChip.dataset.state = simulated
    ? 'simulated'
    : state.connection;
  els.shell.connectionText.textContent = connectionLabel;
  els.shell.menuToggle.dataset.state = simulated
    ? 'simulated'
    : state.connection;

  const showActivity =
    state.connection === 'connected' && state.activity !== 'unknown';
  els.shell.activityChip.hidden = !showActivity;
  if (showActivity) {
    els.shell.activityChip.dataset.state = state.activity;
    els.shell.activityText.textContent =
      state.activity === 'idle' ? 'Idle' : 'Riding';
  }

  els.shell.battery.hidden = state.battery === undefined;
  if (state.battery !== undefined) {
    els.shell.battery.textContent = `Battery ${state.battery}%`;
  }
}

export function setConnectButton(
  els: ShellElements,
  state: ViewState,
): void {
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
    els.connectLabel.textContent = state.savedDevice
      ? 'Reconnect'
      : 'Connect';
  }
}

export function setStrapButton(
  els: ShellElements,
  state: ViewState,
): void {
  const strap = state.strap;
  const connection = strap?.connection ?? 'disconnected';
  const simulated = state.simulated === true;
  const unsupported = state.unsupported === true;

  els.strapButton.disabled =
    unsupported || simulated || connection === 'connecting';
  els.strapPairNew.disabled = unsupported || simulated;
  els.strapForget.disabled = unsupported || simulated;

  let label = 'Connect strap';
  if (unsupported) {
    label = 'Strap unavailable';
  } else if (simulated) {
    label = 'Strap simulated';
  } else if (connection === 'connecting') {
    label = 'Connecting strap…';
  } else if (connection === 'connected') {
    label = 'Disconnect strap';
  } else if (strap?.saved) {
    label = 'Reconnect strap';
  }
  els.strapLabel.textContent = label;

  const noContact =
    connection === 'connected' && strap?.contact === 'no-contact';
  const chipState = noContact
    ? 'warning'
    : simulated
      ? 'simulated'
      : connection;
  els.strapChip.dataset.state = chipState;
  els.strapText.textContent = simulated
    ? noContact
      ? 'Strap no contact'
      : 'Strap simulated'
    : connection === 'connected'
      ? 'Strap on'
      : connection === 'connecting'
        ? 'Strap…'
        : 'Strap off';

  els.strapBattery.hidden = strap?.battery === undefined;
  if (strap?.battery !== undefined) {
    els.strapBattery.textContent = `Strap ${strap.battery}%`;
  }

  let note = '';
  if (strap?.error) {
    note = '';
  } else if (noContact && simulated) {
    note = 'Simulated strap: no contact — enable it in the Sim panel.';
  } else if (simulated) {
    note = 'Simulated chest strap — use the Sim panel.';
  } else if (noContact) {
    note = 'No contact — wet the pads and adjust the strap.';
  } else if (connection === 'connected' && strap?.name) {
    note =
      strap.bpm === undefined
        ? `${strap.name} connected — waiting for a reading. Wear it with moist pads.`
        : `${strap.name} connected.`;
  } else if (connection === 'disconnected' && strap?.saved) {
    note = 'Strap saved. Tap Reconnect strap.';
  }
  els.strapNote.textContent = note;
  els.strapNote.hidden = note === '';

  const error = strap?.error;
  els.strapError.textContent = error
    ? `${error} Check the strap is worn and close any other app using it.`
    : '';
  els.strapError.hidden = !error;
}

export function renderHint(els: ShellElements, state: ViewState): void {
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
    text = state.savedDevice
      ? 'Tap Reconnect, or Connect to choose the bike again. Pedal once to wake it.'
      : 'Pedal once to wake the bike, then tap Connect. Close the YESOUL app first — the bike allows only one connection.';
  }

  els.hint.textContent = text;
  els.hint.hidden = text === '';
}

export function updateThemeButtonLabel(
  button: HTMLElement,
  theme: Pick<ThemeController, 'effective'>,
): void {
  const next = theme.effective() === 'dark' ? 'light' : 'dark';
  button.setAttribute('aria-label', `Switch to ${next} theme`);
  button.title = `Switch to ${next} theme`;
}
