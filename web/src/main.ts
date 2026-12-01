import './styles.css';

import { TELEMETRY_CONFIG } from '../../src/config/telemetry.config';
import { WORKOUT_CONFIG } from '../../src/config/workout.config';
import { gradeForPhase, gradeFromResistance } from '../../src/domain/elevation/grade';
import { maxHeartRate } from '../../src/domain/metrics/heart-rate';
import {
  isDistanceProgram,
  PROGRAMS,
  type WorkoutProgram,
} from '../../src/domain/workout';
import type { TelemetryActivity } from '../../src/ports/telemetry-source';
import {
  SessionTracker,
  type SessionSnapshot,
} from '../../src/services/session-tracker';
import { ProfileService } from '../../src/services/profile';
import { HeartRateController } from '../../src/services/heart-rate-controller';
import {
  TelemetryController,
  type HeartRateOrigin,
} from '../../src/services/telemetry-controller';
import {
  WorkoutSession,
  type WorkoutSessionView,
  type WorkoutStatus,
} from '../../src/services/workout-session';
import { createLocalStorageAppStorage } from './adapters/local-storage';
import {
  createHeartRateSource,
  createTelemetrySource,
} from './app/telemetry-source-factory';
import { startConfetti } from './render/effects/confetti';
import { RideSceneHost } from './render/host';
import { APP_CONFIG, QUERY_PARAMS } from './config/app.config';
import { isWebBluetoothSupported } from './platform/bluetooth-support';
import { browserClock } from './platform/clock';
import { PwaPlatform } from './platform/pwa';
import { Store } from './state/store';
import { ThemeController } from './theme/controller';
import { render } from './ui/index';
import { getElements } from './ui/elements';
import { resolveHeartRate } from './ui/heart-rate';
import {
  initProfile,
  renderHint,
  setConnectButton,
  setStrapButton,
  updateThemeButtonLabel,
} from './ui/shell-view';
import { DialogController } from './ui/dialogs/dialog-controller';
import type { ViewMode, ViewState } from './ui/types';
import {
  initProgramUI,
  populateProgramModal,
  resetProgramDetails,
} from './ui/programs-view';
import { SimulationPanel } from './ui/simulation-panel';
import { mountTemplates } from './ui/templates';

const appRoot = document.getElementById('app-root');
if (!appRoot) throw new Error('Missing #app-root');
mountTemplates(appRoot);
const els = getElements();
const dialogs = new DialogController();
const supported = isWebBluetoothSupported();
const appStorage = createLocalStorageAppStorage();
const profile = new ProfileService(appStorage);
const theme = new ThemeController(appStorage);
theme.init();
const pwa = new PwaPlatform();
pwa.init();

const params = new URLSearchParams(window.location.search);
const enabled = APP_CONFIG.enabledQueryValue;
const mockEnabled =
  params.get(QUERY_PARAMS.mock) === enabled ||
  params.get(QUERY_PARAMS.demo) === enabled;
const rawProgramSpeed = Number(params.get(QUERY_PARAMS.programSpeed));
const programSpeed =
  Number.isFinite(rawProgramSpeed) && rawProgramSpeed > 0
    ? rawProgramSpeed
    : APP_CONFIG.defaultProgramSpeed;

const savedHeartRateDeviceId = appStorage.loadHeartRateDeviceId();
const viewStore = new Store<ViewState>({
  connection: 'disconnected',
  activity: 'unknown',
  mode: 'ride',
  unsupported: !supported,
  maxHeartRate: maxHeartRate(profile.getAge()),
  savedDevice: appStorage.loadDeviceId() !== undefined,
  strap: {
    connection: 'disconnected',
    saved: savedHeartRateDeviceId !== undefined,
  },
});
const view = (): ViewState => viewStore.get();
viewStore.subscribe(() => refresh());

const sessionTracker = new SessionTracker(browserClock);
let simulationPanel: SimulationPanel | undefined;

let lastProgramStatus: WorkoutStatus | null = null;
let celebrationStop: (() => void) | undefined;

const programPlayer = new WorkoutSession(
  (program) => {
    handleProgramChange(program);
  },
  browserClock,
  programSpeed,
);

const heartRate = new HeartRateController(browserClock, {
  onStateChange: (connection) => {
    const strap = view().strap ?? { connection: 'disconnected' as const };
    update({
      strap: {
        ...strap,
        connection,
        ...(connection === 'connected' ? {} : { bpm: undefined }),
      },
    });
    if (connection === 'connected') {
      announceStrap('Chest strap connected.');
    } else if (connection === 'disconnected') {
      announceStrap('Chest strap disconnected.');
    }
  },
  onSample: (sample) => {
    const strap = view().strap;
    if (!strap) return;
    if (sample.contact !== strap.contact) {
      if (sample.contact === 'no-contact') {
        announceStrap(
          'Chest strap lost contact. Wet the pads and adjust the strap.',
        );
      } else if (sample.contact === 'contact') {
        announceStrap('Chest strap contact restored.');
      }
    }
    update({
      strap: {
        ...strap,
        contact: sample.contact,
        bpm: heartRate.bpm(),
      },
    });
    // Keep the HUD/renderer alive when the strap is the only HR source.
    feedRideScene();
  },
  onBattery: (level) => {
    const strap = view().strap;
    if (strap) update({ strap: { ...strap, battery: level } });
  },
  onDisconnected: () => {
    const strap = view().strap;
    if (!strap) return;
    update({
      strap: {
        ...strap,
        connection: 'disconnected',
        bpm: undefined,
        contact: undefined,
      },
      heartRateOrigin: undefined,
    });
  },
  onDiagnostic: (message, error) => console.info(message, error),
  onError: (error) => {
    const strap = view().strap;
    if (strap) {
      update({ strap: { ...strap, error: errorMessage(error) } });
    }
  },
});

const telemetry = new TelemetryController(
  sessionTracker,
  {
    onSnapshot: (snapshot, activity, origin) =>
      applySession(snapshot, activity, origin),
    onActivity: (activity) => {
      update({ activity });
      programPlayer.setActive(isActivityActive());
    },
    onBattery: (level) => update({ battery: level }),
    onDisconnected: () => handleTelemetryDisconnected(),
    onDiagnostic: (message, error) => console.info(message, error),
    onError: (error, fatal) => {
      console.warn(error);
      if (fatal) update({ error: errorMessage(error) });
    },
  },
  heartRate,
);

// Clear a stale strap preview even when no bike packets are arriving.
browserClock.every(1_000, () => {
  const strap = view().strap;
  if (!strap || strap.connection !== 'connected') return;
  const bpm = heartRate.bpm();
  if (strap.bpm === bpm) return;
  update({ strap: { ...strap, bpm } });
  feedRideScene();
});

initProfile(els.metrics, profile, (maxHr) => update({ maxHeartRate: maxHr }));
initProgramUI(els.programs);
updateThemeButtonLabel(els.shell.themeToggle, theme);

let rideScene: RideSceneHost | undefined;

/** The bike counts as active while pedaling; the program follows it. */
function isActivityActive(): boolean {
  const state = view();
  if (state.connection !== 'connected') return false;
  return (
    state.activity === 'riding' ||
    (state.bike?.instantaneousCadence ?? 0) >
      TELEMETRY_CONFIG.activityCadenceRpm
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function announceStrap(message: string): void {
  els.shell.strapLive.textContent = message;
}

function refresh(): void {
  const state = view();
  render(els, state);
  setConnectButton(els.shell, state);
  setStrapButton(els.shell, state);
  renderHint(els.shell, state);
}

function update(patch: Partial<ViewState>): void {
  viewStore.update(patch);
}

function visibleFocus(element: HTMLElement | undefined): HTMLElement | undefined {
  if (!element || !element.isConnected || element.closest('[hidden]')) {
    return undefined;
  }
  return element.getClientRects().length > 0 ? element : undefined;
}

function closeInstallHelp(restoreFocus = true): void {
  if (!els.shell.installHelp.hidden) {
    dialogs.close(els.shell.installHelp, restoreFocus);
  }
  els.shell.installHelp.hidden = true;
  els.shell.installButton.setAttribute('aria-expanded', 'false');
}

function closeStrapHelp(restoreFocus = true): void {
  if (!els.shell.strapHelp.hidden) {
    dialogs.close(els.shell.strapHelp, restoreFocus);
  }
  els.shell.strapHelp.hidden = true;
  els.shell.strapHelpButton.setAttribute('aria-expanded', 'false');
}

function setStrapHelpOpen(open: boolean): void {
  if (!open) {
    closeStrapHelp(true);
    return;
  }
  if (!els.shell.strapHelp.hidden) return;
  els.shell.strapHelpButton.setAttribute('aria-expanded', 'true');
  dialogs.show({
    element: els.shell.strapHelp,
    initialFocus: els.shell.strapHelpClose,
    returnFocus: els.shell.strapHelpButton,
    onClose: () => closeStrapHelp(false),
  });
  els.shell.strapHelp.scrollIntoView({ block: 'start' });
}

function finalizeMenuClosed(): void {
  closeInstallHelp(false);
  closeStrapHelp(false);
  els.shell.menuPanel.hidden = true;
  els.shell.menuBackdrop.hidden = true;
  els.shell.menuToggle.setAttribute('aria-expanded', 'false');
  els.shell.menuToggle.setAttribute('aria-label', 'Open menu');
}

function setMenuOpen(open: boolean): void {
  if (open) {
    els.shell.menuBackdrop.hidden = false;
    els.shell.menuToggle.setAttribute('aria-expanded', 'true');
    els.shell.menuToggle.setAttribute('aria-label', 'Close menu');
    dialogs.show({
      element: els.shell.menuPanel,
      backdrop: els.shell.menuBackdrop,
      dismissOnBackdrop: true,
      initialFocus: els.shell.menuClose,
      returnFocus: els.shell.menuToggle,
      onClose: finalizeMenuClosed,
    });
    return;
  }

  if (!els.shell.menuPanel.hidden) {
    closeInstallHelp(false);
    dialogs.close(els.shell.menuPanel);
  }
  finalizeMenuClosed();
}

function currentRideGrade(): number {
  const program = view().program;
  if (program) {
    const phases = program.program.phases;
    const phase =
      program.position?.phase ??
      (program.status === 'finished'
        ? phases[phases.length - 1]
        : phases[0]);
    return phase ? gradeForPhase(phase) : 0;
  }

  if (view().connection !== 'connected') return 0;
  return gradeFromResistance(view().bike?.resistanceLevel);
}

function feedRideGrade(): void {
  rideScene?.setGrade(currentRideGrade());
}

function effectiveHeartRate(): number | undefined {
  return resolveHeartRate(view()).bpm;
}

function feedRideScene(): void {
  rideScene?.setMotion(
    view().bike?.instantaneousSpeed ?? 0,
    view().bike?.instantaneousCadence ?? 0,
    view().bike?.totalDistance,
  );
  rideScene?.setHeartRate(
    effectiveHeartRate(),
    maxHeartRate(profile.getAge()),
  );
  feedRideGrade();
}

function resetRideScene(): void {
  rideScene?.reset();
}

function applySession(
  snapshot: SessionSnapshot | undefined,
  activity?: TelemetryActivity,
  heartRateOrigin?: HeartRateOrigin,
): void {
  update({
    bike: snapshot?.bike,
    averages: snapshot?.averages,
    heartRateOrigin,
    ...(activity ? { activity } : {}),
  });
  programPlayer.setActive(
    activity ? activity === 'riding' : isActivityActive(),
  );
  programPlayer.setRideTelemetry(
    snapshot?.bike.totalDistance,
    snapshot?.bike.resistanceLevel,
    snapshot?.bike.instantaneousCadence,
  );
  feedRideScene();
}

function resetSessionStats(includeElapsed = false): void {
  applySession(
    sessionTracker.resetStats(telemetry.rawState, includeElapsed),
  );
}

function clearSessionStats(): void {
  sessionTracker.clear();
}

function setMode(mode: ViewMode): void {
  if (view().mode === mode) return;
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

function handleProgramChange(program: WorkoutSessionView | null): void {
  const status = program?.status;

  if (!program || !status || status === 'idle') {
    lastProgramStatus = null;
    stopCelebration();
    update({ program, programScore: undefined, programFinish: undefined });
    feedRideGrade();
    return;
  }

  const distanceProgram = isDistanceProgram(program.program);

  if (status === 'arming') {
    stopCelebration();
    update({ program, programScore: undefined, programFinish: undefined });
  } else if (status === 'running') {
    update({ program });
  } else if (status === 'finished') {
    if (distanceProgram) {
      if (lastProgramStatus !== 'finished') {
        // Freeze the finish fields; the rider may keep rolling behind the overlay.
        const finish = {
          distance: program.total,
          energy: view().bike?.totalEnergy,
          seconds: program.elapsed,
        };
        update({ program, programScore: undefined, programFinish: finish });
        stopCelebration();
        celebrationStop = startConfetti(
          els.programs.finishConfetti,
          WORKOUT_CONFIG.distanceFinishConfettiIntensity,
        );
      }
    } else if (lastProgramStatus !== 'finished' && program.score) {
      const score = program.score;
      const finish = {
        distance: view().bike?.totalDistance,
        energy: view().bike?.totalEnergy,
        seconds: program.elapsed,
      };
      update({ program, programScore: score, programFinish: finish });
      stopCelebration();
      celebrationStop = startConfetti(els.programs.finishConfetti, score.score);
    }
  } else {
    update({ program });
  }

  lastProgramStatus = status;
  feedRideGrade();
}

async function connect(): Promise<void> {
  update({ connection: 'connecting', error: undefined, averages: undefined });
  clearSessionStats();
  sessionTracker.resetAverages();
  programPlayer.setActive(false);

  const choice = createTelemetrySource({
    mock: false,
    savedDeviceId: appStorage.loadDeviceId(),
    clock: browserClock,
  });

  try {
    const info = await telemetry.connect(choice.source);
    if (info.deviceId) {
      appStorage.saveDeviceId(info.deviceId);
      update({ savedDevice: true });
    }
    update({ connection: 'connected', simulated: false });
    programPlayer.setActive(isActivityActive());
    await pwa.acquireWakeLock();
  } catch (error) {
    programPlayer.setActive(false);
    update({
      connection: 'disconnected',
      simulated: false,
      error: errorMessage(error),
    });
  }
}

function disconnect(): void {
  telemetry.disconnect();
  programPlayer.setActive(false);
  sessionTracker.resetAverages();
  resetRideScene();
  void pwa.releaseWakeLock();
  update({
    connection: 'disconnected',
    activity: 'unknown',
    simulated: false,
    heartRateOrigin: undefined,
  });
}

function handleTelemetryDisconnected(): void {
  programPlayer.setActive(false);
  sessionTracker.resetAverages();
  resetRideScene();
  void pwa.releaseWakeLock();
  update({
    connection: 'disconnected',
    activity: 'unknown',
    heartRateOrigin: undefined,
  });
}

async function connectStrap(forcePair = false): Promise<void> {
  if (view().simulated) return;
  const current = view().strap ?? { connection: 'disconnected' as const };
  update({
    strap: { ...current, connection: 'connecting', error: undefined },
  });

  try {
    const source = createHeartRateSource({
      mock: false,
      savedDeviceId: forcePair
        ? undefined
        : appStorage.loadHeartRateDeviceId(),
      forcePair,
      clock: browserClock,
    });
    const info = await heartRate.connect(source);
    if (info.deviceId) appStorage.saveHeartRateDeviceId(info.deviceId);

    const strap = view().strap ?? { connection: 'connected' as const };
    update({
      strap: {
        ...strap,
        connection: 'connected',
        name: info.deviceName,
        sensorLocation: info.sensorLocation,
        saved: Boolean(info.deviceId),
        error: undefined,
      },
    });
  } catch (error) {
    const strap = view().strap ?? { connection: 'disconnected' as const };
    const message = errorMessage(error);
    update({
      strap: {
        ...strap,
        connection: 'disconnected',
        bpm: undefined,
        error: message,
      },
      heartRateOrigin: undefined,
    });
    announceStrap(`Chest strap connection failed: ${message}`);
  }
}

function disconnectStrap(): void {
  heartRate.disconnect();
  const strap = view().strap ?? { connection: 'disconnected' as const };
  update({
    strap: {
      ...strap,
      connection: 'disconnected',
      bpm: undefined,
      contact: undefined,
      error: undefined,
    },
    heartRateOrigin: undefined,
  });
}

function pairNewStrap(): void {
  if (view().simulated) return;
  closeStrapHelp(false);
  disconnectStrap();
  appStorage.clearHeartRateDeviceId();
  void connectStrap(true);
}

function forgetStrap(): void {
  if (view().simulated) return;
  closeStrapHelp(false);
  disconnectStrap();
  appStorage.clearHeartRateDeviceId();
  update({
    strap: {
      connection: 'disconnected',
      saved: false,
      simulated: false,
    },
    heartRateOrigin: undefined,
  });
  announceStrap('Saved chest strap forgotten.');
}

async function startSimulation(): Promise<void> {
  const choice = createTelemetrySource({
    mock: true,
    clock: browserClock,
  });
  try {
    heartRate.disconnect();
    await telemetry.connect(choice.source);
    if (choice.simulation) {
      update({
        simulated: true,
        connection: 'connected',
        activity: 'riding',
        strap: { connection: 'connecting', simulated: true, saved: false },
      });
      simulationPanel = new SimulationPanel(choice.simulation, () =>
        profile.getAge(),
      );
      const heartRateSource = createHeartRateSource({
        mock: true,
        simulation: choice.simulation,
        clock: browserClock,
      });
      await heartRate.connect(heartRateSource);
      const strap = view().strap ?? { connection: 'connected' as const };
      update({
        strap: {
          ...strap,
          connection: 'connected',
          simulated: true,
          name: 'Simulated chest strap',
          saved: false,
        },
      });
    }
    update({ simulated: true, connection: 'connected', activity: 'riding' });
    programPlayer.setActive(isActivityActive());
  } catch (error) {
    heartRate.disconnect();
    simulationPanel?.dispose();
    simulationPanel = undefined;
    telemetry.disconnect();
    update({
      simulated: false,
      connection: 'disconnected',
      error: errorMessage(error),
      strap: {
        connection: 'disconnected',
        saved: appStorage.loadHeartRateDeviceId() !== undefined,
      },
    });
  }
}

function stopSimulation(): void {
  if (!view().simulated) return;
  simulationPanel?.dispose();
  simulationPanel = undefined;
  heartRate.disconnect();
  telemetry.disconnect();
  clearSessionStats();
  sessionTracker.resetAverages();
  programPlayer.setActive(false);
  resetRideScene();
  update({
    simulated: false,
    connection: 'disconnected',
    activity: 'unknown',
    bike: undefined,
    averages: undefined,
    heartRateOrigin: undefined,
    strap: {
      connection: 'disconnected',
      saved: appStorage.loadHeartRateDeviceId() !== undefined,
    },
  });
}

els.shell.connectButton.addEventListener('click', () => {
  setMenuOpen(false);
  if (view().simulated) {
    stopSimulation();
    void connect();
    return;
  }
  if (view().connection === 'connected') disconnect();
  else void connect();
});

els.shell.strapButton.addEventListener('click', () => {
  const strap = view().strap;
  if (view().simulated || strap?.connection === 'connecting') return;
  if (strap?.connection === 'connected') {
    disconnectStrap();
    return;
  }
  void connectStrap(false);
});
els.shell.strapHelpButton.addEventListener('click', () => {
  setStrapHelpOpen(els.shell.strapHelp.hidden);
});
els.shell.strapHelpClose.addEventListener('click', () => setStrapHelpOpen(false));
els.shell.strapPairNew.addEventListener('click', () => pairNewStrap());
els.shell.strapForget.addEventListener('click', () => forgetStrap());

function setInstallHelpOpen(open: boolean): void {
  if (!open) {
    closeInstallHelp(true);
    return;
  }
  if (!els.shell.installHelp.hidden) return;
  els.shell.installButton.setAttribute('aria-expanded', 'true');
  dialogs.show({
    element: els.shell.installHelp,
    initialFocus: els.shell.installHelpClose,
    returnFocus: els.shell.installButton,
    onClose: () => closeInstallHelp(false),
  });
  els.shell.installHelp.scrollIntoView({ block: 'start' });
}

if (pwa.isStandalone()) els.shell.installButton.hidden = true;

const androidIntent = pwa.androidIntentUrl(window.location.href);
if (androidIntent) {
  els.shell.openInChrome.href = androidIntent;
  els.shell.openInChrome.hidden = false;
}

pwa.onInstallChange((available) => {
  if (available) {
    if (!pwa.isStandalone()) els.shell.installButton.hidden = false;
    return;
  }
  els.shell.installButton.hidden = true;
  els.shell.installHelp.hidden = true;
  els.shell.installButton.setAttribute('aria-expanded', 'false');
});

els.shell.installButton.addEventListener('click', () => {
  if (pwa.installAvailable()) {
    void pwa.promptInstall();
    return;
  }
  setInstallHelpOpen(els.shell.installHelp.hidden);
});
els.shell.installHelpClose.addEventListener('click', () => setInstallHelpOpen(false));

els.shell.menuToggle.addEventListener('click', () => {
  setMenuOpen(els.shell.menuPanel.hidden);
});
els.shell.menuClose.addEventListener('click', () => setMenuOpen(false));

for (const tab of els.shell.viewTabs) {
  tab.addEventListener('click', () => {
    const target = tab.dataset.view;
    if (target === 'metrics' || target === 'programs' || target === 'ride') {
      setMode(target);
      setMenuOpen(false);
    }
  });
}

function toggleProgramPause(): void {
  const status = view().program?.status;
  if (status === 'running') programPlayer.pause();
  else if (status === 'auto-paused' || status === 'manual-paused') programPlayer.resume();
}

function startProgram(program: WorkoutProgram): void {
  closeProgramModal(false);
  resetProgramDetails(els.programs);
  resetSessionStats();
  programPlayer.setActive(isActivityActive());
  programPlayer.start(program);
  setMode('ride');
  els.shell.menuToggle.focus();
}

let modalProgram: WorkoutProgram | undefined;

function openProgramModal(program: WorkoutProgram, trigger: HTMLElement): void {
  modalProgram = program;
  populateProgramModal(els.programs, program);
  refresh();
  dialogs.show({
    element: els.programs.programModal,
    dismissOnBackdrop: true,
    initialFocus: els.programs.programModalClose,
    returnFocus: () => visibleFocus(trigger) ?? els.shell.menuToggle,
  });
}

function closeProgramModal(refocus = true): void {
  if (els.programs.programModal.hidden) return;
  dialogs.close(els.programs.programModal, refocus);
}

function openStopConfirm(trigger: HTMLElement): void {
  const status = view().program?.status;
  if (!status || status === 'idle') {
    programPlayer.stop();
    return;
  }
  if (status === 'finished') {
    programPlayer.stop();
    resetSessionStats();
    return;
  }
  dialogs.show({
    element: els.dialogs.stopConfirm,
    dismissOnBackdrop: true,
    initialFocus: els.dialogs.stopConfirmCancel,
    returnFocus: () => visibleFocus(trigger) ?? els.shell.menuToggle,
  });
}

function closeStopConfirm(refocus = true): void {
  if (els.dialogs.stopConfirm.hidden) return;
  dialogs.close(els.dialogs.stopConfirm, refocus);
}

function confirmStopProgram(): void {
  closeStopConfirm(false);
  programPlayer.stop();
  resetSessionStats();
  els.shell.menuToggle.focus();
}

function openResetConfirm(trigger: HTMLElement): void {
  dialogs.show({
    element: els.dialogs.resetConfirm,
    dismissOnBackdrop: true,
    initialFocus: els.dialogs.resetConfirmCancel,
    returnFocus: () => visibleFocus(trigger) ?? els.shell.menuToggle,
  });
}

function closeResetConfirm(refocus = true): void {
  if (els.dialogs.resetConfirm.hidden) return;
  dialogs.close(els.dialogs.resetConfirm, refocus);
}

function confirmResetRide(): void {
  closeResetConfirm();
  resetSessionStats(true);
}

els.programs.programGrid.addEventListener('click', (event) => {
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
els.programs.programModalClose.addEventListener('click', () => closeProgramModal());
els.programs.programModalCancel.addEventListener('click', () => closeProgramModal());
els.programs.programModalStart.addEventListener('click', () => {
  if (modalProgram) startProgram(modalProgram);
});
els.ride.programPause.addEventListener('click', toggleProgramPause);
els.programs.programsPause.addEventListener('click', toggleProgramPause);
els.ride.programStop.addEventListener('click', () => openStopConfirm(els.ride.programStop));
els.programs.programsStop.addEventListener('click', () => openStopConfirm(els.programs.programsStop));
els.programs.programsRide.addEventListener('click', () => setMode('ride'));
els.ride.rideReset.addEventListener('click', () => openResetConfirm(els.ride.rideReset));
els.dialogs.resetConfirmCancel.addEventListener('click', () => closeResetConfirm());
els.dialogs.resetConfirmAccept.addEventListener('click', confirmResetRide);
els.programs.programFinishDone.addEventListener('click', () => {
  programPlayer.done();
  resetSessionStats();
  setMode('programs');
  els.shell.menuToggle.focus();
});
els.dialogs.stopConfirmCancel.addEventListener('click', () => closeStopConfirm());
els.dialogs.stopConfirmAccept.addEventListener('click', confirmStopProgram);

els.shell.themeToggle.addEventListener('click', () => {
  theme.toggle();
  updateThemeButtonLabel(els.shell.themeToggle, theme);
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    rideScene?.stop();
    return;
  }
  if (view().mode === 'ride') rideScene?.start();
  if (view().connection === 'connected' && !pwa.wakeLockActive) {
    void pwa.acquireWakeLock();
  }
});

refresh();

if (mockEnabled) void startSimulation();

rideScene = new RideSceneHost({ canvas: els.ride.rideCanvas });
feedRideScene();
if (view().mode === 'ride') rideScene.start();

window.addEventListener('pagehide', (event) => {
  if (!event.persisted) rideScene?.destroy();
});

if (import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void pwa.registerServiceWorker(import.meta.env.BASE_URL);
  });
}

pwa.onUpdateReady(() => {
  console.info('App update ready — reload to use the new version.');
});
