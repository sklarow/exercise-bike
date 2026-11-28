import './styles.css';

import { mergeBikeState, type BikeState } from '../../src/ftms';
import { connectBike, isWebBluetoothSupported, type BikeConnection } from './ble';
import {
  getElements,
  hasSavedDevice,
  initTheme,
  render,
  renderHint,
  setConnectButton,
  toggleTheme,
  updateThemeButtonLabel,
  type ViewState,
} from './ui';

const DEVICE_KEY = 'yesoul-device-id';

const els = getElements();
initTheme();
updateThemeButtonLabel(els.themeToggle);

const supported = isWebBluetoothSupported();
let connection: BikeConnection | undefined;
let bikeState: BikeState | undefined;
let wakeLock: WakeLockSentinel | undefined;
let view: ViewState = {
  connection: 'disconnected',
  activity: 'unknown',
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
        },
        onTrainingStatus: (status) => {
          update({ activity: status.code === 0x01 ? 'idle' : 'riding' });
        },
        onBattery: (level) => update({ battery: level }),
        onDisconnect: () => {
          if (!connection) return;
          connection = undefined;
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
  void releaseWakeLock();
  update({ connection: 'disconnected', activity: 'unknown' });
}

els.connectButton.addEventListener('click', () => {
  if (view.connection === 'connected') disconnect();
  else void connect();
});

els.themeToggle.addEventListener('click', () => {
  toggleTheme();
  updateThemeButtonLabel(els.themeToggle);
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && view.connection === 'connected' && !wakeLock) {
    void acquireWakeLock();
  }
});

refresh();
