import { formatDuration, type BikeState } from '../../src/ftms';
import { MAX_AGE, MIN_AGE, maxHeartRate } from '../../src/hr-zones';
import { loadAge, saveAge } from './profile';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected';
export type ActivityState = 'unknown' | 'idle' | 'riding';
export type ViewMode = 'metrics' | 'ride';

export interface ViewState {
  connection: ConnectionState;
  activity: ActivityState;
  mode: ViewMode;
  bike?: BikeState;
  battery?: number;
  error?: string;
  unsupported?: boolean;
  simulated?: boolean;
}

export interface Elements {
  app: HTMLElement;
  connectionChip: HTMLElement;
  connectionText: HTMLElement;
  activityChip: HTMLElement;
  activityText: HTMLElement;
  battery: HTMLElement;
  connectButton: HTMLButtonElement;
  viewToggle: HTMLButtonElement;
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
}

export function getElements(): Elements {
  const byId = <T extends HTMLElement>(id: string): T => {
    const element = document.getElementById(id);
    if (!element) throw new Error(`Missing element #${id}`);
    return element as T;
  };

  return {
    app: byId('app'),
    connectionChip: byId('connection-chip'),
    connectionText: byId('connection-text'),
    activityChip: byId('activity-chip'),
    activityText: byId('activity-text'),
    battery: byId('battery'),
    connectButton: byId<HTMLButtonElement>('connect-button'),
    viewToggle: byId<HTMLButtonElement>('view-toggle'),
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
  els.metricsView.hidden = riding;
  els.rideHud.hidden = !riding;
  els.viewToggle.textContent = riding ? 'Metrics' : 'Ride';
  els.viewToggle.setAttribute('aria-pressed', String(riding));
  els.viewToggle.title = riding ? 'Switch to metrics view' : 'Switch to ride view';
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
