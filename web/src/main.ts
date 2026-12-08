import './styles.css';

import { TELEMETRY_CONFIG } from '../../src/config/telemetry.config';
import { WORKOUT_CONFIG } from '../../src/config/workout.config';
import {
  buildDashboardSummary,
  recentWorkouts,
} from '../../src/domain/dashboard/summary';
import { gradeForPhase, gradeFromResistance } from '../../src/domain/elevation/grade';
import type { Profile, WorkoutRecord } from '../../src/domain/profile/types';
import {
  isDistanceProgram,
  PROGRAMS,
  type WorkoutProgram,
} from '../../src/domain/workout';
import type { TelemetryActivity } from '../../src/ports/telemetry-source';
import type { ProfileEditMode } from './ui/profile-edit-view';
import {
  ExerciseTracker,
  type ExerciseSessionView,
  type ScoringProfile,
} from '../../src/services/exercise-tracker';
import {
  SessionTracker,
  type SessionSnapshot,
} from '../../src/services/session-tracker';
import { ProfilesService } from '../../src/services/profiles';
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
import {
  createLocalStorageAppStorage,
  createLocalStorageProfileStore,
} from './adapters/local-storage';
import {
  createHeartRateSource,
  createTelemetrySource,
} from './app/telemetry-source-factory';
import { startConfetti } from './render/effects/confetti';
import { RideSceneHost } from './render/host';
import { APP_CONFIG, QUERY_PARAMS } from './config/app.config';
import { isWebBluetoothSupported } from './platform/bluetooth-support';
import { browserClock } from './platform/clock';
import { browserWallClock } from './platform/wall-clock';
import { PwaPlatform } from './platform/pwa';
import { Store } from './state/store';
import { ThemeController } from './theme/controller';
import { render } from './ui/index';
import { getElements } from './ui/elements';
import { resolveHeartRate } from './ui/heart-rate';
import {
  renderHint,
  setConnectButton,
  setStrapButton,
  updateThemeButtonLabel,
} from './ui/shell-view';
import { initDashboardUI } from './ui/dashboard-view';
import {
  fillProfileForm,
  readProfileDraft,
  showProfileErrors,
  updateProfilePreview,
  validateForm,
} from './ui/profile-edit-view';
import { DialogController } from './ui/dialogs/dialog-controller';
import type { DashboardViewState, ViewMode, ViewState } from './ui/types';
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
const profileStore = createLocalStorageProfileStore();
const profiles = new ProfilesService(
  profileStore,
  browserWallClock,
  () => crypto.randomUUID(),
);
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

let savedConfirmation = '';

function scoringFor(profile: Profile): ScoringProfile {
  return {
    profileId: profile.id,
    maxHr: profiles.resolveMaxHeartRate(profile.id),
    restingHr: profile.restingHr,
    moderateWatts: profiles.moderateWatts(profile.id),
  };
}

function makeDashboardState(
  profile: Profile | undefined,
  live: ExerciseSessionView | null,
): DashboardViewState | undefined {
  if (!profile) return undefined;
  const todayKey = browserWallClock.localDateKey(
    browserWallClock.nowEpochMs(),
  );
  return {
    summary: buildDashboardSummary(
      profile.workoutHistory,
      todayKey,
      live
        ? {
            dateKey: todayKey,
            points: live.points,
            activeSeconds: live.activeSeconds,
          }
        : undefined,
    ),
    recent: recentWorkouts(profile.workoutHistory, 10),
    weightDue: profiles.weightReminderDue(profile.id),
    ...(savedConfirmation ? { savedMessage: savedConfirmation } : {}),
  };
}

const initialProfile = profiles.active();
const viewStore = new Store<ViewState>({
  connection: 'disconnected',
  activity: 'unknown',
  mode: 'profiles',
  unsupported: !supported,
  maxHeartRate: profiles.resolveMaxHeartRate(),
  savedDevice: initialProfile?.devices.bikeId !== undefined,
  strap: {
    connection: 'disconnected',
    saved: initialProfile?.devices.heartRateId !== undefined,
    skipped: initialProfile?.heartRatePreference === 'skip',
  },
  profiles: profiles.list(),
  activeProfileId: profiles.activeProfileId(),
  ...(initialProfile ? { activeProfile: initialProfile } : {}),
  dashboard: makeDashboardState(initialProfile, null),
  move: null,
});
const view = (): ViewState => viewStore.get();
viewStore.subscribe(() => refresh());

const sessionTracker = new SessionTracker(browserClock);
const exercise = new ExerciseTracker(
  browserClock,
  browserWallClock,
  () => crypto.randomUUID(),
  {
    onChange: (session) => handleExerciseChange(session),
    onCompleted: (record) => handleWorkoutCompleted(record),
  },
);
syncExerciseProfile();
profiles.subscribe(() => handleProfilesChange());
let simulationPanel: SimulationPanel | undefined;

function syncExerciseProfile(): void {
  const active = profiles.active();
  exercise.setProfile(active ? scoringFor(active) : null);
}

function syncExerciseContext(): void {
  const programView = view().program;
  const status = programView?.status;
  const programActive =
    programView !== undefined &&
    (status === 'arming' ||
      status === 'running' ||
      status === 'auto-paused' ||
      status === 'manual-paused');
  exercise.setContext({
    activity: view().activity,
    paused: status === 'auto-paused' || status === 'manual-paused',
    ...(programActive && programView
      ? { program: { id: programView.program.id, name: programView.program.name } }
      : {}),
  });
}

function handleProfilesChange(): void {
  const active = profiles.active();
  syncExerciseProfile();
  const strap = view().strap ?? { connection: 'disconnected' as const };
  update({
    profiles: profiles.list(),
    activeProfileId: profiles.activeProfileId(),
    ...(active ? { activeProfile: active } : { activeProfile: undefined }),
    maxHeartRate: profiles.resolveMaxHeartRate(),
    savedDevice: active?.devices.bikeId !== undefined,
    strap: {
      ...strap,
      saved: active?.devices.heartRateId !== undefined,
      skipped:
        active?.heartRatePreference === 'skip' &&
        strap.connection !== 'connected',
    },
    dashboard: makeDashboardState(active, exercise.view()),
  });
  if (
    !active &&
    view().mode !== 'profiles' &&
    view().mode !== 'profile-edit'
  ) {
    setMode('profiles');
  }
}

function handleExerciseChange(session: ExerciseSessionView | null): void {
  update({
    move: session,
    dashboard: makeDashboardState(profiles.active(), session),
  });
}

function handleWorkoutCompleted(record: WorkoutRecord): void {
  const owner = profiles
    .list()
    .find((profile) => profile.id === record.profileId);
  if (!owner) return;
  const active = profiles.active();
  const idleSaved = record.endedReason === 'idle';
  if (idleSaved && active?.id === record.profileId) {
    savedConfirmation = 'Workout saved to your history.';
  }
  profiles.recordWorkout(record);
  els.shell.programLive.textContent = `Workout saved: ${record.pointsEarned} Move Points.`;
  if (idleSaved && active?.id === record.profileId) {
    resetSessionStats(true);
    setMode('dashboard');
    window.setTimeout(() => {
      savedConfirmation = '';
      update({
        dashboard: makeDashboardState(profiles.active(), exercise.view()),
      });
    }, 5_000);
  }
}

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
      syncExerciseContext();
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

initDashboardUI(els.dashboard);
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

let rideToastTimer: number | undefined;

/** Short visible status for ride actions that would otherwise only reach SRs. */
function showRideToast(message: string): void {
  els.ride.rideToast.textContent = message;
  els.ride.rideToast.hidden = false;
  window.clearTimeout(rideToastTimer);
  rideToastTimer = window.setTimeout(() => {
    els.ride.rideToast.hidden = true;
    els.ride.rideToast.textContent = '';
  }, 3_000);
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
  rideScene?.setHeartRate(effectiveHeartRate(), view().maxHeartRate);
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
  const summaryVisible =
    view().programFinish !== undefined ||
    view().freeRideSummary !== undefined;
  if (!summaryVisible) {
    // Move Points accrue only during a ride. Browsing the dashboard while the
    // pedals turn must not start a workout.
    if (snapshot && view().mode === 'ride') exercise.observe(snapshot);
    syncExerciseContext();
  }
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
    syncExerciseContext();
    feedRideGrade();
    return;
  }

  const distanceProgram = isDistanceProgram(program.program);
  if (status === 'finished' && lastProgramStatus !== 'finished') {
    exercise.programFinished();
  }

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
  syncExerciseContext();
  feedRideGrade();
}

interface ConnectionOptions {
  allowChooser?: boolean;
  forcePair?: boolean;
  silent?: boolean;
  profileId?: string;
}

function targetProfile(profileId?: string): Profile | undefined {
  const id = profileId ?? profiles.activeProfileId();
  return id ? profiles.list().find((candidate) => candidate.id === id) : undefined;
}

async function connect(options: ConnectionOptions = {}): Promise<boolean> {
  const target = targetProfile(options.profileId);
  if (!target) {
    setMode('profiles');
    return false;
  }
  update({
    connection: 'connecting',
    ...(options.silent ? {} : { error: undefined }),
    averages: undefined,
  });
  clearSessionStats();
  sessionTracker.resetAverages();
  programPlayer.setActive(false);

  const choice = createTelemetrySource({
    mock: false,
    savedDeviceId: target.devices.bikeId,
    forcePair: options.forcePair === true,
    allowChooser: options.allowChooser !== false,
    clock: browserClock,
  });

  try {
    const info = await telemetry.connect(choice.source);
    if (info.deviceId) {
      profiles.setBikeDevice(target.id, info.deviceId, info.deviceName);
      update({ savedDevice: true });
    }
    update({ connection: 'connected', simulated: false, error: undefined });
    programPlayer.setActive(isActivityActive());
    await pwa.acquireWakeLock();
    return true;
  } catch (error) {
    programPlayer.setActive(false);
    const message = errorMessage(error);
    if (options.silent) {
      update({
        connection: 'disconnected',
        simulated: false,
        deviceCheck: {
          visible: true,
          attempting: false,
          message,
        },
      });
    } else {
      update({
        connection: 'disconnected',
        simulated: false,
        error: message,
      });
    }
    return false;
  }
}

function disconnect(): void {
  exercise.end('disconnect');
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
  exercise.end('disconnect');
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

async function connectStrap(
  forcePair = false,
  options: ConnectionOptions = {},
): Promise<boolean> {
  if (view().simulated) return false;
  const target = targetProfile(options.profileId);
  if (!target) return false;
  const current = view().strap ?? { connection: 'disconnected' as const };
  update({
    strap: {
      ...current,
      connection: 'connecting',
      ...(options.silent ? {} : { error: undefined }),
      skipped: false,
    },
  });

  try {
    const source = createHeartRateSource({
      mock: false,
      savedDeviceId: forcePair ? undefined : target.devices.heartRateId,
      forcePair,
      allowChooser: options.allowChooser !== false,
      clock: browserClock,
    });
    const info = await heartRate.connect(source);
    if (info.deviceId) {
      profiles.setHeartRateDevice(target.id, info.deviceId, info.deviceName);
    }
    if (target.heartRatePreference === 'skip') {
      profiles.setHeartRatePreference(target.id, 'ask');
    }

    const strap = view().strap ?? { connection: 'connected' as const };
    update({
      strap: {
        ...strap,
        connection: 'connected',
        name: info.deviceName,
        sensorLocation: info.sensorLocation,
        saved: Boolean(info.deviceId),
        error: undefined,
        skipped: false,
      },
    });
    return true;
  } catch (error) {
    const strap = view().strap ?? { connection: 'disconnected' as const };
    const message = errorMessage(error);
    if (options.silent) {
      update({
        strap: {
          ...strap,
          connection: 'disconnected',
          bpm: undefined,
          error: undefined,
          skipped: false,
        },
        deviceCheck: {
          visible: view().deviceCheck?.visible === true,
          attempting: false,
          message,
        },
      });
    } else {
      update({
        strap: {
          ...strap,
          connection: 'disconnected',
          bpm: undefined,
          error: message,
          skipped: false,
        },
        heartRateOrigin: undefined,
      });
      announceStrap(`Chest strap connection failed: ${message}`);
    }
    return false;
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
      skipped: false,
    },
    heartRateOrigin: undefined,
  });
}

function pairNewStrap(): void {
  if (view().simulated) return;
  closeStrapHelp(false);
  heartRate.disconnect();
  void connectStrap(true, { allowChooser: true });
}

function forgetStrap(): void {
  if (view().simulated) return;
  const target = profiles.active();
  closeStrapHelp(false);
  heartRate.disconnect();
  if (target) profiles.clearHeartRateDevice(target.id);
  update({
    strap: {
      connection: 'disconnected',
      saved: false,
      simulated: false,
      skipped: false,
    },
    heartRateOrigin: undefined,
  });
  announceStrap('Saved chest strap forgotten.');
}

function pairNewBike(): void {
  telemetry.disconnect();
  void connect({ forcePair: true, allowChooser: true });
}

function forgetBike(): void {
  const target = profiles.active();
  if (!target) return;
  if (view().connection === 'connected') telemetry.disconnect();
  profiles.clearBikeDevice(target.id);
  update({ savedDevice: false, connection: 'disconnected', activity: 'unknown' });
  announceStrap('Saved bike forgotten.');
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
      simulationPanel = new SimulationPanel(
        choice.simulation,
        () => view().maxHeartRate,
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
    const active = profiles.active();
    update({
      simulated: false,
      connection: 'disconnected',
      error: errorMessage(error),
      strap: {
        connection: 'disconnected',
        saved: active?.devices.heartRateId !== undefined,
        skipped: active?.heartRatePreference === 'skip',
      },
    });
  }
}

function stopSimulation(): void {
  if (!view().simulated) return;
  exercise.end('disconnect');
  simulationPanel?.dispose();
  simulationPanel = undefined;
  heartRate.disconnect();
  telemetry.disconnect();
  clearSessionStats();
  sessionTracker.resetAverages();
  programPlayer.setActive(false);
  resetRideScene();
  const active = profiles.active();
  update({
    simulated: false,
    connection: 'disconnected',
    activity: 'unknown',
    bike: undefined,
    averages: undefined,
    heartRateOrigin: undefined,
    strap: {
      connection: 'disconnected',
      saved: active?.devices.heartRateId !== undefined,
      skipped: active?.heartRatePreference === 'skip',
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
    if (
      target === 'dashboard' ||
      target === 'metrics' ||
      target === 'programs'
    ) {
      setMode(target);
      setMenuOpen(false);
    }
  });
}
els.shell.profileButton.addEventListener('click', () => {
  setMode('profiles');
  setMenuOpen(false);
});
els.metrics.editProfile.addEventListener('click', () => {
  openProfileEdit(profiles.activeProfileId());
});
els.dashboard.editProfile.addEventListener('click', () => {
  openProfileEdit(profiles.activeProfileId());
});
els.dashboard.switchProfile.addEventListener('click', () => setMode('profiles'));
els.dashboard.bikeChip.addEventListener('click', () => openDeviceCheck());
els.dashboard.hrChip.addEventListener('click', () => openDeviceCheck());

function toggleProgramPause(): void {
  const status = view().program?.status;
  if (status === 'running') programPlayer.pause();
  else if (status === 'auto-paused' || status === 'manual-paused') programPlayer.resume();
}

function startProgram(program: WorkoutProgram): void {
  closeProgramModal(false);
  resetProgramDetails(els.programs);
  exercise.programStarted({ id: program.id, name: program.name });
  resetSessionStats();
  programPlayer.setActive(isActivityActive());
  programPlayer.start(program);
  syncExerciseContext();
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
    setMode('dashboard');
    return;
  }
  const session = exercise.view();
  const canSave = session !== null && session.activeSeconds >= 30;
  els.dialogs.stopConfirmSave.hidden = !canSave;
  els.dialogs.stopConfirmBody.textContent = canSave
    ? "Save the workout you've earned, or discard it along with the program progress?"
    : 'This workout is too short to save. Discard it along with the program progress?';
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

function confirmStopProgram(save: boolean): void {
  closeStopConfirm(false);
  const record = exercise.stopProgram(save);
  if (save) {
    const message = record
      ? `Workout saved: ${record.pointsEarned} Move Points.`
      : 'Ride too short to save.';
    els.shell.programLive.textContent = message;
    showRideToast(message);
  } else {
    showRideToast('Workout discarded.');
  }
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
  exercise.resetFreeRide();
  resetSessionStats(true);
}

function endFreeRide(): void {
  const live = exercise.view();
  const record = exercise.finishFreeRide();
  if (!record) {
    if (live?.kind === 'free') {
      // Under the 30-second minimum: close the ride instead of leaving the
      // rider on a screen where End Ride appears to do nothing.
      const message = 'Ride discarded — under 30 seconds.';
      els.shell.programLive.textContent = 'Ride discarded: under 30 seconds.';
      setMode('dashboard');
      resetSessionStats(true);
      showRideToast(message);
      return;
    }
    showRideToast('No ride in progress.');
    return;
  }
  update({ freeRideSummary: record });
}

function finishFreeRideSummary(): void {
  update({ freeRideSummary: undefined });
  resetSessionStats(true);
  setMode('dashboard');
  els.shell.menuToggle.focus();
}

let profileEditMode: ProfileEditMode = 'create';
let editingProfileId: string | null = null;
let profileEditReturnMode: ViewMode = 'profiles';
let pendingDeleteProfileId: string | null = null;

function todayKey(): string {
  return browserWallClock.localDateKey(browserWallClock.nowEpochMs());
}

function openProfileEdit(profileId: string | null): void {
  if (profileId === null && exercise.view()) {
    const message = 'Finish the current ride before adding a profile.';
    els.profiles.hint.textContent = message;
    els.profiles.hint.dataset.state = 'warning';
    window.setTimeout(() => {
      els.profiles.hint.textContent = 'Tap a profile to continue.';
      delete els.profiles.hint.dataset.state;
    }, 4_000);
    return;
  }
  const profile = profileId
    ? profiles.list().find((candidate) => candidate.id === profileId)
    : undefined;
  if (profileId !== null && !profile) return;
  profileEditMode = profile ? 'edit' : 'create';
  editingProfileId = profile?.id ?? null;
  const origin = view().mode;
  profileEditReturnMode =
    origin === 'dashboard' || origin === 'metrics' || origin === 'programs'
      ? origin
      : 'profiles';
  fillProfileForm(els.profileEdit, profile, profileEditMode, todayKey());
  setMode('profile-edit');
}

function closeProfileEdit(): void {
  setMode(profileEditReturnMode);
}

function refreshEditDeviceLabels(): void {
  const profile = editingProfileId
    ? profiles.list().find((candidate) => candidate.id === editingProfileId)
    : undefined;
  els.profileEdit.bike.textContent =
    profile?.devices.bikeName ??
    (profile?.devices.bikeId ? 'Saved bike' : 'Not paired');
  els.profileEdit.strap.textContent =
    profile?.devices.heartRateName ??
    (profile?.devices.heartRateId ? 'Saved strap' : 'Not paired');
}

function parseOptional(value: string): number | undefined {
  if (value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function saveProfile(): void {
  const validation = validateForm(els.profileEdit, todayKey());
  if (!validation.valid) {
    showProfileErrors(els.profileEdit, validation.errors);
    return;
  }
  const draft = readProfileDraft(els.profileEdit);
  const weight = parseOptional(draft.weight);
  const height = parseOptional(draft.height);
  const resting = parseOptional(draft.restingHr) ?? 70;
  const maxOverride = parseOptional(draft.maxHeartRateOverride);
  const manual = parseOptional(draft.manualWatts);
  const dateOfBirth = draft.dateOfBirth.trim() === '' ? undefined : draft.dateOfBirth;

  if (profileEditMode === 'create') {
    profiles.create({
      name: draft.name,
      ...(dateOfBirth ? { dateOfBirth } : {}),
      ...(weight !== undefined ? { weightKg: weight } : {}),
      ...(height !== undefined ? { heightCm: height } : {}),
      sex: draft.sex,
      ...(maxOverride !== undefined
        ? { maxHeartRateOverride: maxOverride }
        : {}),
      restingHr: resting,
      vibeTheme: draft.vibeTheme,
    });
  } else if (editingProfileId) {
    profiles.update(editingProfileId, {
      name: draft.name,
      dateOfBirth: dateOfBirth ?? null,
      weightKg: weight ?? null,
      heightCm: height ?? null,
      sex: draft.sex,
      maxHeartRateOverride: maxOverride ?? null,
      restingHr: resting,
      vibeTheme: draft.vibeTheme,
      calibrationMode: draft.calibrationMode,
      manualWatts: draft.calibrationMode === 'manual' ? manual ?? null : null,
      heartRatePreference: els.profileEdit.heartRatePreference.value as
        | 'ask'
        | 'strap'
        | 'skip',
    });
  }
  if (profiles.hasSaveError()) {
    showProfileErrors(els.profileEdit, [
      'Profile saved in memory, but this browser could not persist it.',
    ]);
    return;
  }
  closeProfileEdit();
}

function openDeleteProfileConfirm(
  profileId: string,
  trigger: HTMLElement,
): void {
  const profile = profiles.list().find((candidate) => candidate.id === profileId);
  if (!profile) return;
  pendingDeleteProfileId = profileId;
  els.dialogs.profileDeleteBody.textContent = `Delete ${profile.name}? Its workout history, saved devices, and calibration will be removed.`;
  dialogs.show({
    element: els.dialogs.profileDeleteConfirm,
    dismissOnBackdrop: true,
    initialFocus: els.dialogs.profileDeleteCancel,
    returnFocus: () => visibleFocus(trigger) ?? els.shell.menuToggle,
  });
}

function closeDeleteProfileConfirm(refocus = true): void {
  if (els.dialogs.profileDeleteConfirm.hidden) return;
  dialogs.close(els.dialogs.profileDeleteConfirm, refocus);
}

function confirmDeleteProfile(): void {
  const id = pendingDeleteProfileId;
  closeDeleteProfileConfirm(false);
  pendingDeleteProfileId = null;
  if (!id) return;
  const name = profiles.list().find((profile) => profile.id === id)?.name;
  // The rider chose to delete the profile; the live ride it owns has nowhere
  // to go, so drop it and stop any program rather than blocking the deletion.
  const droppedRide = exercise.view()?.profileId === id;
  if (droppedRide) {
    exercise.discard();
    const status = view().program?.status;
    if (
      status === 'arming' ||
      status === 'running' ||
      status === 'auto-paused' ||
      status === 'manual-paused'
    ) {
      programPlayer.stop();
    }
    resetSessionStats(true);
  }
  profiles.remove(id);
  setMode('profiles');
  els.shell.menuToggle.focus();
  showRideToast(
    droppedRide
      ? `${name ?? 'Profile'} deleted; the current ride was discarded.`
      : `${name ?? 'Profile'} deleted.`,
  );
}

async function pairEditingBike(): Promise<void> {
  if (!editingProfileId) return;
  await connect({
    forcePair: true,
    allowChooser: true,
    silent: true,
    profileId: editingProfileId,
  });
  refreshEditDeviceLabels();
}

async function pairEditingStrap(): Promise<void> {
  if (!editingProfileId) return;
  heartRate.disconnect();
  await connectStrap(true, {
    allowChooser: true,
    silent: true,
    profileId: editingProfileId,
  });
  refreshEditDeviceLabels();
}

function forgetEditingBike(): void {
  if (!editingProfileId) return;
  profiles.clearBikeDevice(editingProfileId);
  refreshEditDeviceLabels();
}

function forgetEditingStrap(): void {
  if (!editingProfileId) return;
  heartRate.disconnect();
  profiles.clearHeartRateDevice(editingProfileId);
  refreshEditDeviceLabels();
}

function selectProfile(profileId: string): void {
  const session = exercise.view();
  if (session && session.profileId !== profileId) {
    const message = 'Finish the current ride before switching profiles.';
    els.shell.programLive.textContent = message;
    els.profiles.hint.textContent = message;
    els.profiles.hint.dataset.state = 'warning';
    window.setTimeout(() => {
      els.profiles.hint.textContent = 'Tap a profile to continue.';
      delete els.profiles.hint.dataset.state;
    }, 4_000);
    return;
  }
  els.profiles.hint.textContent = 'Tap a profile to continue.';
  delete els.profiles.hint.dataset.state;
  if (!profiles.setActive(profileId)) return;
  setMenuOpen(false);
  setMode('profiles');
  openDeviceCheck();
}

function openDeviceCheck(): void {
  if (!profiles.active()) {
    setMode('profiles');
    return;
  }
  update({
    deviceCheck: { visible: true, attempting: true, message: '' },
  });
  dialogs.show({
    element: els.deviceCheck.deviceCheck,
    dismissOnBackdrop: false,
    initialFocus: els.deviceCheck.continueButton,
    returnFocus: () => els.shell.menuToggle,
  });
  void attemptSavedDevices();
}

function closeDeviceCheck(): void {
  if (els.deviceCheck.deviceCheck.hidden) return;
  dialogs.close(els.deviceCheck.deviceCheck, false);
  update({ deviceCheck: { visible: false, attempting: false } });
}

async function attemptSavedDevices(): Promise<void> {
  const active = profiles.active();
  if (!active) {
    closeDeviceCheck();
    return;
  }
  if (view().simulated) {
    update({
      deviceCheck: {
        visible: true,
        attempting: false,
        message:
          active.heartRatePreference === 'skip'
            ? 'Simulated bike is ready. HR monitor is off.'
            : 'Simulated bike and strap are ready.',
      },
    });
    return;
  }

  let bikeReady = view().connection === 'connected';
  if (!bikeReady && active.devices.bikeId) {
    bikeReady = await connect({
      allowChooser: false,
      silent: true,
      profileId: active.id,
    });
  }
  let hrReady =
    view().strap?.connection === 'connected' ||
    active.heartRatePreference === 'skip';
  if (
    !hrReady &&
    active.devices.heartRateId &&
    active.heartRatePreference !== 'skip'
  ) {
    hrReady = await connectStrap(false, {
      allowChooser: false,
      silent: true,
      profileId: active.id,
    });
  }

  const parts: string[] = [];
  if (bikeReady) parts.push('Bike ready');
  else if (active.devices.bikeId) parts.push('Tap Reconnect for the bike');
  else parts.push('Pair a bike');
  if (active.heartRatePreference === 'skip') parts.push('No HR monitor');
  else if (hrReady) parts.push('HR ready');
  else if (active.devices.heartRateId) parts.push('Tap Reconnect for the strap');
  else parts.push('Pair a strap or ride without HR');
  update({
    deviceCheck: {
      visible: true,
      attempting: false,
      message: parts.join(' · '),
    },
  });
}

async function reconnectBikeFromCheck(): Promise<void> {
  const active = profiles.active();
  if (!active) return;
  update({ deviceCheck: { visible: true, attempting: true } });
  const ok = await connect({
    allowChooser: true,
    silent: true,
    profileId: active.id,
  });
  update({
    deviceCheck: {
      visible: true,
      attempting: false,
      message: ok ? 'Bike connected.' : 'Bike connection was not completed.',
    },
  });
}

async function reconnectStrapFromCheck(): Promise<void> {
  const active = profiles.active();
  if (!active) return;
  update({ deviceCheck: { visible: true, attempting: true } });
  const ok = await connectStrap(false, {
    allowChooser: true,
    silent: true,
    profileId: active.id,
  });
  update({
    deviceCheck: {
      visible: true,
      attempting: false,
      message: ok ? 'HR strap connected.' : 'HR strap connection was not completed.',
    },
  });
}

function toggleHeartRatePreference(): void {
  const active = profiles.active();
  if (!active) return;
  if (active.heartRatePreference === 'skip') {
    profiles.setHeartRatePreference(active.id, 'ask');
    if (view().deviceCheck?.visible) void attemptSavedDevices();
    return;
  }
  profiles.setHeartRatePreference(active.id, 'skip');
  if (view().strap?.connection === 'connected') disconnectStrap();
  const strap = view().strap ?? { connection: 'disconnected' as const };
  update({
    strap: { ...strap, connection: 'disconnected', skipped: true, bpm: undefined },
    heartRateOrigin: undefined,
  });
  if (view().deviceCheck?.visible) void attemptSavedDevices();
}

function selectFreeRide(): void {
  const active = profiles.active();
  if (!active) {
    setMode('profiles');
    return;
  }
  const status = view().program?.status;
  if (
    status === 'arming' ||
    status === 'running' ||
    status === 'auto-paused' ||
    status === 'manual-paused'
  ) {
    setMode('ride');
    return;
  }
  if (view().connection !== 'connected') {
    openDeviceCheck();
    return;
  }
  programPlayer.done();
  resetSessionStats();
  setMode('ride');
  syncExerciseContext();
}

els.dashboard.freeRide.addEventListener('click', selectFreeRide);
els.dashboard.chooseProgram.addEventListener('click', () => setMode('programs'));
els.dashboard.resumeProgram.addEventListener('click', () => setMode('ride'));
els.dashboard.weightSave.addEventListener('click', () => {
  const active = profiles.active();
  if (!active) return;
  const weight = Number(els.dashboard.weightInput.value);
  if (!Number.isFinite(weight) || weight < 30 || weight > 250) {
    els.dashboard.weightBannerDetail.textContent =
      'Enter a weight between 30 and 250 kg.';
    return;
  }
  profiles.markWeightUpdated(active.id, weight);
});
els.dashboard.weightSnooze.addEventListener('click', () => {
  const active = profiles.active();
  if (active) profiles.snoozeWeightReminder(active.id);
});

els.profiles.grid.addEventListener('click', (event) => {
  const target =
    event.target instanceof Element
      ? event.target.closest<HTMLElement>('[data-action]')
      : null;
  if (!target) return;
  const action = target.dataset.action;
  const id = target.dataset.profileId;
  if (action === 'add') openProfileEdit(null);
  else if (action === 'select' && id) selectProfile(id);
  else if (action === 'edit' && id) openProfileEdit(id);
  else if (action === 'delete' && id) {
    openDeleteProfileConfirm(id, target);
  }
});
els.profiles.emptyAdd.addEventListener('click', () => openProfileEdit(null));
els.profileEdit.back.addEventListener('click', closeProfileEdit);
els.profileEdit.cancel.addEventListener('click', closeProfileEdit);
els.profileEdit.save.addEventListener('click', saveProfile);
els.profileEdit.deleteProfile.addEventListener('click', () => {
  if (editingProfileId) {
    openDeleteProfileConfirm(editingProfileId, els.profileEdit.deleteProfile);
  }
});
els.profileEdit.pairBike.addEventListener('click', () => void pairEditingBike());
els.profileEdit.pairStrap.addEventListener('click', () => void pairEditingStrap());
els.profileEdit.forgetBike.addEventListener('click', forgetEditingBike);
els.profileEdit.forgetStrap.addEventListener('click', forgetEditingStrap);
for (const input of [
  els.profileEdit.name,
  els.profileEdit.dob,
  els.profileEdit.weight,
  els.profileEdit.sex,
  els.profileEdit.maxHrOverride,
  els.profileEdit.calibrationMode,
  els.profileEdit.manualWatts,
  els.profileEdit.vibe,
]) {
  input.addEventListener('input', () => updateProfilePreview(els.profileEdit, todayKey()));
  input.addEventListener('change', () => updateProfilePreview(els.profileEdit, todayKey()));
}

els.deviceCheck.close.addEventListener('click', closeDeviceCheck);
els.deviceCheck.changeProfile.addEventListener('click', () => {
  closeDeviceCheck();
  setMode('profiles');
});
els.deviceCheck.continueButton.addEventListener('click', () => {
  closeDeviceCheck();
  setMode('dashboard');
});
els.deviceCheck.bikeReconnect.addEventListener('click', () =>
  void reconnectBikeFromCheck(),
);
els.deviceCheck.heartRateReconnect.addEventListener('click', () =>
  void reconnectStrapFromCheck(),
);
els.deviceCheck.pairBike.addEventListener('click', () => {
  const active = profiles.active();
  if (!active) return;
  void connect({ forcePair: true, allowChooser: true, profileId: active.id });
});
els.deviceCheck.pairHeartRate.addEventListener('click', () => {
  const active = profiles.active();
  if (!active) return;
  heartRate.disconnect();
  void connectStrap(true, { allowChooser: true, profileId: active.id });
});
els.deviceCheck.noHeartRate.addEventListener('click', toggleHeartRatePreference);
els.dialogs.profileDeleteCancel.addEventListener('click', () =>
  closeDeleteProfileConfirm(),
);
els.dialogs.profileDeleteAccept.addEventListener('click', confirmDeleteProfile);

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
  update({ programFinish: undefined, programScore: undefined });
  setMode('dashboard');
  els.shell.menuToggle.focus();
});
els.ride.rideEnd.addEventListener('click', endFreeRide);
els.freeRide.done.addEventListener('click', finishFreeRideSummary);
els.dialogs.stopConfirmCancel.addEventListener('click', () => closeStopConfirm());
els.dialogs.stopConfirmSave.addEventListener('click', () =>
  confirmStopProgram(true),
);
els.dialogs.stopConfirmAccept.addEventListener('click', () =>
  confirmStopProgram(false),
);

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

if (mockEnabled && profiles.list().length === 0) {
  profiles.create({
    name: 'Sim Rider',
    weightKg: 75,
    sex: 'unspecified',
  });
}

refresh();

if (mockEnabled) void startSimulation();

rideScene = new RideSceneHost({ canvas: els.ride.rideCanvas });
feedRideScene();
if (view().mode === 'ride') rideScene.start();

window.addEventListener('pagehide', (event) => {
  exercise.end('pagehide');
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
