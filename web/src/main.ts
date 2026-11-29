import './styles.css';

import { mergeBikeState, type BikeState } from '../../src/ftms';
import { gradeForPhase, gradeFromResistance } from '../../src/grade';
import { maxHeartRate } from '../../src/hr-zones';
import {
  isDistanceProgram,
  PROGRAMS,
  type WorkoutProgram,
} from '../../src/program';
import { ProgramScorer } from '../../src/program-score';
import { RollingAverage } from '../../src/rolling-average';
import { SessionAverages } from '../../src/session-averages';
import { connectBike, isWebBluetoothSupported, type BikeConnection } from './ble';
import { startConfetti } from './confetti';
import { createMockController, type MockController } from './mock';
import { loadAge } from './profile';
import { ProgramPlayer, type ProgramStatus, type ProgramView } from './program-player';
import type { RideSceneHandle } from './ride-scene';
import {
  getElements,
  hasSavedDevice,
  initProfile,
  initProgramUI,
  initTheme,
  populateProgramModal,
  render,
  resetProgramDetails,
  renderHint,
  setConnectButton,
  toggleTheme,
  updateThemeButtonLabel,
  type ViewMode,
  type ViewState,
} from './ui';

const DEVICE_KEY = 'yesoul-device-id';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const els = getElements();
initTheme();
initProfile(els);
initProgramUI(els);
updateThemeButtonLabel(els.themeToggle);

function webglAvailable(): boolean {
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2') ?? probe.getContext('webgl'));
  } catch {
    return false;
  }
}

const rideCanvas = document.getElementById('ride-canvas');
let rideScene: RideSceneHandle | undefined;

const supported = isWebBluetoothSupported();
const params = new URLSearchParams(window.location.search);
const mockEnabled = params.get('mock') === '1' || params.get('demo') === '1';
const rawProgramSpeed = Number(params.get('programSpeed'));
const programSpeed = Number.isFinite(rawProgramSpeed) && rawProgramSpeed > 0 ? rawProgramSpeed : 1;

let connection: BikeConnection | undefined;
let bikeState: BikeState | undefined;
const TELEMETRY_AVERAGE_MS = 3000;
const cadenceAverage = new RollingAverage(TELEMETRY_AVERAGE_MS);
const speedAverage = new RollingAverage(TELEMETRY_AVERAGE_MS);
const sessionAverages = new SessionAverages();
let sessionOffsets = { elapsed: 0, distance: 0, energy: 0 };
let lastRawCounters = { elapsed: 0, distance: 0, energy: 0 };
let wakeLock: WakeLockSentinel | undefined;
let mock: MockController | undefined;
let simulating = false;
let view: ViewState = {
  connection: 'disconnected',
  activity: 'unknown',
  mode: 'ride',
  unsupported: !supported,
};

let programScorer: ProgramScorer | undefined;
let nextScoreSecond = 0;
let lastProgramStatus: ProgramStatus | null = null;
let celebrationStop: (() => void) | undefined;

const programPlayer = new ProgramPlayer((program) => {
  handleProgramChange(program);
}, programSpeed);

/** The bike counts as active while pedaling; the program follows it. */
function isActivityActive(): boolean {
  if (simulating) return view.activity === 'riding';
  if (!connection) return false;
  return view.activity === 'riding' || (bikeState?.instantaneousCadence ?? 0) > 0.5;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function refresh(): void {
  render(els, view);
  setConnectButton(els, view);
  renderHint(els, view);
}

function update(patch: Partial<ViewState>): void {
  view = { ...view, ...patch };
  refresh();
}

function setMenuOpen(open: boolean): void {
  els.menuPanel.hidden = !open;
  els.menuBackdrop.hidden = !open;
  els.menuToggle.setAttribute('aria-expanded', String(open));
  els.menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  if (!open && !els.installHelp.hidden) {
    els.installHelp.hidden = true;
    els.installButton.setAttribute('aria-expanded', 'false');
  }
  if (open) els.menuClose.focus();
  else els.menuToggle.focus();
}

function currentRideGrade(): number {
  if (view.program) {
    const phases = view.program.program.phases;
    const phase =
      view.program.position?.phase ??
      (view.program.status === 'finished'
        ? phases[phases.length - 1]
        : phases[0]);
    return phase ? gradeForPhase(phase) : 0;
  }

  if (view.connection !== 'connected') return 0;
  return gradeFromResistance(view.bike?.resistanceLevel);
}

function feedRideGrade(): void {
  rideScene?.setGrade(currentRideGrade());
}

function feedRideScene(): void {
  rideScene?.setMotion(
    view.bike?.instantaneousSpeed ?? 0,
    view.bike?.instantaneousCadence ?? 0,
    view.bike?.totalDistance,
  );
  rideScene?.setHeartRate(view.bike?.heartRate, maxHeartRate(loadAge()));
  feedRideGrade();
}

function resetRideScene(): void {
  rideScene?.setMotion(0, 0);
  rideScene?.setHeartRate(undefined, maxHeartRate(loadAge()));
  rideScene?.setGrade(0);
}

function sessionValue(value: number | undefined, offset: number): number | undefined {
  if (value === undefined) return undefined;
  return Math.max(0, value - offset);
}

/** Keep the app's elapsed/distance/calories relative to a reset point. */
function sessionBike(): BikeState | undefined {
  if (!bikeState) return undefined;
  const smoothedCadence = cadenceAverage.value();
  const smoothedSpeed = speedAverage.value();
  return {
    ...bikeState,
    instantaneousCadence:
      smoothedCadence === undefined
        ? bikeState.instantaneousCadence
        : Math.round(smoothedCadence),
    instantaneousSpeed:
      smoothedSpeed === undefined ? bikeState.instantaneousSpeed : smoothedSpeed,
    elapsedTime: sessionValue(bikeState.elapsedTime, sessionOffsets.elapsed),
    totalDistance: sessionValue(bikeState.totalDistance, sessionOffsets.distance),
    totalEnergy: sessionValue(bikeState.totalEnergy, sessionOffsets.energy),
  };
}

function sampleTelemetryAverage(): void {
  if (bikeState?.instantaneousCadence !== undefined) {
    cadenceAverage.push(bikeState.instantaneousCadence, performance.now());
  }
  if (bikeState?.instantaneousSpeed !== undefined) {
    speedAverage.push(bikeState.instantaneousSpeed, performance.now());
  }
}

function resetTelemetryAverage(): void {
  cadenceAverage.reset();
  speedAverage.reset();
}

function noteRawCounters(): void {
  if (!bikeState) return;
  if (bikeState.elapsedTime !== undefined) {
    if (bikeState.elapsedTime < lastRawCounters.elapsed) sessionOffsets.elapsed = 0;
    lastRawCounters.elapsed = bikeState.elapsedTime;
  }
  if (bikeState.totalDistance !== undefined) {
    if (bikeState.totalDistance < lastRawCounters.distance) sessionOffsets.distance = 0;
    lastRawCounters.distance = bikeState.totalDistance;
  }
  if (bikeState.totalEnergy !== undefined) {
    if (bikeState.totalEnergy < lastRawCounters.energy) sessionOffsets.energy = 0;
    lastRawCounters.energy = bikeState.totalEnergy;
  }
}

/** Re-render telemetry using the current session offsets. */
function syncBike(activity?: 'riding' | 'idle'): void {
  noteRawCounters();
  const session = sessionBike();
  if (session) {
    sessionAverages.sample(
      {
        cadence: session.instantaneousCadence,
        resistance: session.resistanceLevel,
        heartRate: session.heartRate,
        speedKmh: session.instantaneousSpeed,
        energyKcal: session.totalEnergy,
      },
      performance.now(),
    );
  }
  const averages = sessionAverages.value();
  update(
    activity
      ? { bike: session, averages, activity }
      : { bike: session, averages },
  );
  programPlayer.setActive(isActivityActive());
  programPlayer.setRideTelemetry(session?.totalDistance, session?.resistanceLevel);
  feedRideScene();
}

function resetSessionStats(includeElapsed = false): void {
  sessionOffsets = {
    elapsed: includeElapsed ? (bikeState?.elapsedTime ?? 0) : sessionOffsets.elapsed,
    distance: bikeState?.totalDistance ?? 0,
    energy: bikeState?.totalEnergy ?? 0,
  };
  sessionAverages.reset();
  syncBike();
}

function clearSessionStats(): void {
  sessionOffsets = { elapsed: 0, distance: 0, energy: 0 };
  lastRawCounters = { elapsed: 0, distance: 0, energy: 0 };
  sessionAverages.reset();
}

function setMode(mode: ViewMode): void {
  if (view.mode === mode) return;
  update({ mode });
  if (mode === 'ride') {
    feedRideScene();
    rideScene?.start();
  } else {
    rideScene?.stop();
  }
}

function stopCelebration(): void {
  celebrationStop?.();
  celebrationStop = undefined;
}

function sampleProgramSeconds(limit: number): void {
  if (!programScorer) return;
  const cadence = view.bike?.instantaneousCadence;
  const resistance = view.bike?.resistanceLevel;
  while (nextScoreSecond < limit) {
    programScorer.sampleAt(nextScoreSecond, cadence, resistance);
    nextScoreSecond += 1;
  }
}

function handleProgramChange(program: ProgramView | null): void {
  const status = program?.status;

  if (!program || !status || status === 'idle') {
    programScorer = undefined;
    nextScoreSecond = 0;
    lastProgramStatus = null;
    stopCelebration();
    update({ program, programScore: undefined, programFinish: undefined });
    feedRideGrade();
    return;
  }

  const distanceProgram = isDistanceProgram(program.program);
  const timeProgram =
    program.program.metric === 'time' ? program.program : undefined;

  if (status === 'arming') {
    stopCelebration();
    if (distanceProgram) {
      programScorer = undefined;
      nextScoreSecond = 0;
    } else if (timeProgram && (lastProgramStatus !== 'arming' || !programScorer)) {
      programScorer = new ProgramScorer(timeProgram);
      nextScoreSecond = 0;
    }
    update({ program, programScore: undefined, programFinish: undefined });
  } else if (status === 'running') {
    if (!distanceProgram && timeProgram) {
      if (!programScorer) {
        programScorer = new ProgramScorer(timeProgram);
        nextScoreSecond = 0;
      }
      sampleProgramSeconds(Math.min(program.total, Math.floor(program.elapsed)));
    }
    update({ program });
  } else if (status === 'finished') {
    if (distanceProgram) {
      if (lastProgramStatus !== 'finished') {
        // Freeze the finish fields; the rider may keep rolling behind the overlay.
        const finish = {
          distance: view.bike?.totalDistance,
          energy: view.bike?.totalEnergy,
          seconds: program.elapsed,
        };
        update({ program, programScore: undefined, programFinish: finish });
        stopCelebration();
        celebrationStop = startConfetti(els.finishConfetti, 80);
      }
    } else if (timeProgram) {
      if (!programScorer) {
        programScorer = new ProgramScorer(timeProgram);
        nextScoreSecond = 0;
      }
      sampleProgramSeconds(program.total);

      if (lastProgramStatus !== 'finished') {
        const score = programScorer.result();
        const finish = {
          distance: view.bike?.totalDistance,
          energy: view.bike?.totalEnergy,
          seconds: program.elapsed,
        };
        update({ program, programScore: score, programFinish: finish });
        stopCelebration();
        celebrationStop = startConfetti(els.finishConfetti, score.score);
      }
    }
  } else {
    update({ program });
  }

  lastProgramStatus = status;
  feedRideGrade();
}

async function acquireWakeLock(): Promise<void> {
  if (!('wakeLock' in navigator)) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
  } catch {
    wakeLock = undefined;
  }
}

async function releaseWakeLock(): Promise<void> {
  await wakeLock?.release().catch(() => undefined);
  wakeLock = undefined;
}

async function connect(): Promise<void> {
  update({ connection: 'connecting', error: undefined, averages: undefined });
  clearSessionStats();
  resetTelemetryAverage();
  programPlayer.setActive(false);

  try {
    connection = await connectBike(
      {
        onData: (data) => {
          bikeState = mergeBikeState(bikeState, data);
          sampleTelemetryAverage();
          syncBike();
        },
        onTrainingStatus: (status) => {
          update({ activity: status.code === 0x01 ? 'idle' : 'riding' });
          programPlayer.setActive(isActivityActive());
        },
        onBattery: (level) => update({ battery: level }),
        onDisconnect: () => {
          if (!connection) return;
          connection = undefined;
          programPlayer.setActive(false);
          resetTelemetryAverage();
          resetRideScene();
          void releaseWakeLock();
          update({ connection: 'disconnected', activity: 'unknown' });
        },
      },
      hasSavedDevice() ? (localStorage.getItem(DEVICE_KEY) ?? undefined) : undefined,
    );

    localStorage.setItem(DEVICE_KEY, connection.deviceId);
    update({ connection: 'connected' });
    programPlayer.setActive(isActivityActive());
    await acquireWakeLock();
  } catch (error) {
    connection = undefined;
    programPlayer.setActive(false);
    update({ connection: 'disconnected', error: errorMessage(error) });
  }
}

function disconnect(): void {
  const current = connection;
  connection = undefined;
  current?.close();
  programPlayer.setActive(false);
  resetTelemetryAverage();
  resetRideScene();
  void releaseWakeLock();
  update({ connection: 'disconnected', activity: 'unknown' });
}

function stopSimulation(): void {
  if (!simulating) return;
  simulating = false;
  mock?.stop();
  bikeState = undefined;
  clearSessionStats();
  resetTelemetryAverage();
  programPlayer.setActive(false);
  resetRideScene();
  update({
    simulated: false,
    connection: 'disconnected',
    activity: 'unknown',
    bike: undefined,
    averages: undefined,
  });
}

els.connectButton.addEventListener('click', () => {
  setMenuOpen(false);
  if (simulating) {
    stopSimulation();
    void connect();
    return;
  }
  if (view.connection === 'connected') disconnect();
  else void connect();
});

let installPrompt: BeforeInstallPromptEvent | undefined;

function isStandaloneApp(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function setInstallHelpOpen(open: boolean): void {
  els.installHelp.hidden = !open;
  els.installButton.setAttribute('aria-expanded', String(open));
  if (open) {
    els.installHelpClose.focus();
    els.installHelp.scrollIntoView({ block: 'start' });
  } else {
    els.installButton.focus();
  }
}

if (isStandaloneApp()) els.installButton.hidden = true;

if (/Android/i.test(navigator.userAgent)) {
  const target = new URL(window.location.href);
  target.search = '';
  target.hash = '';
  const scheme = target.protocol.replace(':', '');
  els.openInChrome.href = `intent://${target.host}${target.pathname}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(target.href)};end`;
  els.openInChrome.hidden = false;
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event as BeforeInstallPromptEvent;
  if (!isStandaloneApp()) els.installButton.hidden = false;
});

window.addEventListener('appinstalled', () => {
  installPrompt = undefined;
  els.installButton.hidden = true;
  els.installHelp.hidden = true;
  els.installButton.setAttribute('aria-expanded', 'false');
});

els.installButton.addEventListener('click', () => {
  const install = installPrompt;
  if (install) {
    installPrompt = undefined;
    void install.prompt();
    return;
  }
  setInstallHelpOpen(els.installHelp.hidden);
});
els.installHelpClose.addEventListener('click', () => setInstallHelpOpen(false));

els.menuToggle.addEventListener('click', () => {
  setMenuOpen(els.menuPanel.hidden);
});
els.menuClose.addEventListener('click', () => setMenuOpen(false));
els.menuBackdrop.addEventListener('click', () => setMenuOpen(false));
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (!els.stopConfirm.hidden) {
    closeStopConfirm();
    return;
  }
  if (!els.resetConfirm.hidden) {
    closeResetConfirm();
    return;
  }
  if (!els.programModal.hidden) {
    closeProgramModal();
    return;
  }
  if (!els.menuPanel.hidden) setMenuOpen(false);
});

for (const tab of els.viewTabs) {
  tab.addEventListener('click', () => {
    const target = tab.dataset.view;
    if (target === 'metrics' || target === 'programs' || target === 'ride') {
      setMode(target);
      setMenuOpen(false);
    }
  });
}

function toggleProgramPause(): void {
  const status = view.program?.status;
  if (status === 'running') programPlayer.pause();
  else if (status === 'auto-paused' || status === 'manual-paused') programPlayer.resume();
}

function startProgram(program: WorkoutProgram): void {
  closeProgramModal(false);
  resetProgramDetails(els);
  resetSessionStats();
  programPlayer.setActive(isActivityActive());
  programPlayer.start(program);
  setMode('ride');
}

let programModalTrigger: HTMLElement | undefined;
let modalProgram: WorkoutProgram | undefined;

function openProgramModal(program: WorkoutProgram, trigger: HTMLElement): void {
  programModalTrigger = trigger;
  modalProgram = program;
  populateProgramModal(els, program);
  els.programModal.hidden = false;
  refresh();
  els.programModalClose.focus();
}

function closeProgramModal(refocus = true): void {
  if (els.programModal.hidden) return;
  els.programModal.hidden = true;
  const trigger = programModalTrigger;
  programModalTrigger = undefined;
  if (!refocus) return;
  if (trigger && trigger.offsetParent !== null) trigger.focus();
  else els.menuToggle.focus();
}

let stopTrigger: HTMLElement | undefined;

function openStopConfirm(trigger: HTMLElement): void {
  const status = view.program?.status;
  if (!status || status === 'idle') {
    programPlayer.stop();
    return;
  }
  if (status === 'finished') {
    programPlayer.stop();
    resetSessionStats();
    return;
  }
  stopTrigger = trigger;
  els.stopConfirm.hidden = false;
  els.stopConfirmCancel.focus();
}

function closeStopConfirm(refocus = true): void {
  if (els.stopConfirm.hidden) return;
  els.stopConfirm.hidden = true;
  const trigger = stopTrigger;
  stopTrigger = undefined;
  if (!refocus) return;
  if (trigger && trigger.offsetParent !== null) trigger.focus();
  else els.menuToggle.focus();
}

function confirmStopProgram(): void {
  closeStopConfirm(false);
  programPlayer.stop();
  resetSessionStats();
  els.menuToggle.focus();
}

let resetTrigger: HTMLElement | undefined;

function openResetConfirm(trigger: HTMLElement): void {
  resetTrigger = trigger;
  els.resetConfirm.hidden = false;
  els.resetConfirmCancel.focus();
}

function closeResetConfirm(refocus = true): void {
  if (els.resetConfirm.hidden) return;
  els.resetConfirm.hidden = true;
  const trigger = resetTrigger;
  resetTrigger = undefined;
  if (!refocus) return;
  if (trigger && trigger.offsetParent !== null) trigger.focus();
  else els.menuToggle.focus();
}

function confirmResetRide(): void {
  closeResetConfirm();
  resetSessionStats(true);
}

els.programGrid.addEventListener('click', (event) => {
  const target =
    event.target instanceof Element
      ? event.target.closest<HTMLElement>('[data-program-id]')
      : null;
  if (!target) return;
  const program = PROGRAMS.find(
    (candidate) => candidate.id === target.dataset.programId,
  );
  if (!program) return;
  if (target.dataset.action === 'start') startProgram(program);
  else if (target.dataset.action === 'more') openProgramModal(program, target);
});
els.programModalClose.addEventListener('click', () => closeProgramModal());
els.programModalCancel.addEventListener('click', () => closeProgramModal());
els.programModalStart.addEventListener('click', () => {
  if (modalProgram) startProgram(modalProgram);
});
els.programModal.addEventListener('click', (event) => {
  if (event.target === els.programModal) closeProgramModal();
});
els.programPause.addEventListener('click', toggleProgramPause);
els.programsPause.addEventListener('click', toggleProgramPause);
els.programStop.addEventListener('click', () => openStopConfirm(els.programStop));
els.programsStop.addEventListener('click', () => openStopConfirm(els.programsStop));
els.programsRide.addEventListener('click', () => setMode('ride'));
els.rideReset.addEventListener('click', () => openResetConfirm(els.rideReset));
els.resetConfirmCancel.addEventListener('click', () => closeResetConfirm());
els.resetConfirmAccept.addEventListener('click', confirmResetRide);
els.resetConfirm.addEventListener('click', (event) => {
  if (event.target === els.resetConfirm) closeResetConfirm();
});
els.programFinishDone.addEventListener('click', () => {
  programPlayer.done();
  resetSessionStats();
  setMode('programs');
});
els.stopConfirmCancel.addEventListener('click', () => closeStopConfirm());
els.stopConfirmAccept.addEventListener('click', confirmStopProgram);
els.stopConfirm.addEventListener('click', (event) => {
  if (event.target === els.stopConfirm) closeStopConfirm();
});

els.themeToggle.addEventListener('click', () => {
  toggleTheme();
  updateThemeButtonLabel(els.themeToggle);
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    rideScene?.stop();
    return;
  }
  if (view.mode === 'ride') rideScene?.start();
  if (view.connection === 'connected' && !wakeLock) void acquireWakeLock();
});

refresh();

if (mockEnabled) {
  mock = createMockController((sample) => {
    if (!simulating) return;
    bikeState = mergeBikeState(bikeState, sample.data);
    // FTMS packets omit fields they don't carry; the mock's heart-rate toggle
    // must clear the last value rather than leave a stale reading.
    if (sample.data.heartRate === undefined) delete bikeState.heartRate;
    sampleTelemetryAverage();
    syncBike(sample.activity);
  });
  simulating = true;
  update({ simulated: true, connection: 'connected', activity: 'riding' });
}

async function setupRideScene(): Promise<void> {
  if (!(rideCanvas instanceof HTMLCanvasElement)) return;
  if (!webglAvailable()) {
    console.warn('WebGL is not available; the ride scene cannot render.');
    return;
  }

  const { createRoad3D } = await import('./road3d');
  rideScene = createRoad3D(rideCanvas);
  document.body.dataset.renderer = '3d';
  console.info('Ride scene: Three.js');

  feedRideScene();
  if (view.mode === 'ride') rideScene.start();
}

void setupRideScene();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .catch((error) => console.warn('Service worker registration failed', error));
  });
}
