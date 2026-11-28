import './styles.css';

import { mergeBikeState, type BikeState } from '../../src/ftms';
import { maxHeartRate } from '../../src/hr-zones';
import { connectBike, isWebBluetoothSupported, type BikeConnection } from './ble';
import { createMockController, type MockController } from './mock';
import { loadAge } from './profile';
import type { RideSceneHandle } from './ride-scene';
import {
  getElements,
  hasSavedDevice,
  initProfile,
  initTheme,
  render,
  renderHint,
  setConnectButton,
  toggleTheme,
  updateThemeButtonLabel,
  type ViewMode,
  type ViewState,
} from './ui';

const DEVICE_KEY = 'yesoul-device-id';

const els = getElements();
initTheme();
initProfile(els);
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

let connection: BikeConnection | undefined;
let bikeState: BikeState | undefined;
let wakeLock: WakeLockSentinel | undefined;
let mock: MockController | undefined;
let simulating = false;
let view: ViewState = {
  connection: 'disconnected',
  activity: 'unknown',
  mode: 'metrics',
  unsupported: !supported,
};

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

function feedRideScene(): void {
  rideScene?.setMotion(
    bikeState?.instantaneousSpeed ?? 0,
    bikeState?.instantaneousCadence ?? 0,
    bikeState?.totalDistance,
  );
  rideScene?.setHeartRate(bikeState?.heartRate, maxHeartRate(loadAge()));
}

function resetRideScene(): void {
  rideScene?.setMotion(0, 0);
  rideScene?.setHeartRate(undefined, maxHeartRate(loadAge()));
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
  update({ connection: 'connecting', error: undefined });

  try {
    connection = await connectBike(
      {
        onData: (data) => {
          bikeState = mergeBikeState(bikeState, data);
          update({ bike: bikeState });
          feedRideScene();
        },
        onTrainingStatus: (status) => {
          update({ activity: status.code === 0x01 ? 'idle' : 'riding' });
        },
        onBattery: (level) => update({ battery: level }),
        onDisconnect: () => {
          if (!connection) return;
          connection = undefined;
          resetRideScene();
          void releaseWakeLock();
          update({ connection: 'disconnected', activity: 'unknown' });
        },
      },
      hasSavedDevice() ? (localStorage.getItem(DEVICE_KEY) ?? undefined) : undefined,
    );

    localStorage.setItem(DEVICE_KEY, connection.deviceId);
    update({ connection: 'connected' });
    await acquireWakeLock();
  } catch (error) {
    connection = undefined;
    update({ connection: 'disconnected', error: errorMessage(error) });
  }
}

function disconnect(): void {
  const current = connection;
  connection = undefined;
  current?.close();
  resetRideScene();
  void releaseWakeLock();
  update({ connection: 'disconnected', activity: 'unknown' });
}

function stopSimulation(): void {
  if (!simulating) return;
  simulating = false;
  mock?.stop();
  bikeState = undefined;
  resetRideScene();
  update({ simulated: false, connection: 'disconnected', activity: 'unknown', bike: undefined });
}

els.connectButton.addEventListener('click', () => {
  if (simulating) {
    stopSimulation();
    void connect();
    return;
  }
  if (view.connection === 'connected') disconnect();
  else void connect();
});

els.viewToggle.addEventListener('click', () => {
  setMode(view.mode === 'ride' ? 'metrics' : 'ride');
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
    update({ bike: bikeState, activity: sample.activity });
    feedRideScene();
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
