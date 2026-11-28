/**
 * Simulated bike + heart-rate inputs for checking features without a workout.
 * Enabled with ?mock=1 (or the older ?demo=1). The panel stays out of the way
 * once closed; the "Sim" button reopens it.
 */
import type { IndoorBikeData } from '../../src/ftms';
import { heartRateZone, heartRateZoneRange, maxHeartRate, zoneColor } from '../../src/hr-zones';
import { loadAge } from './profile';

const SPEED_PER_RPM = 0.3797;

export interface MockSample {
  data: IndoorBikeData;
  activity: 'riding' | 'idle';
}

export interface MockController {
  stop(): void;
  hide(): void;
}

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

export function createMockController(onSample: (sample: MockSample) => void): MockController {
  const panel = element<HTMLElement>('mock-panel');
  const fab = element<HTMLButtonElement>('mock-fab');
  const close = element<HTMLButtonElement>('mock-close');
  const pedalingInput = element<HTMLInputElement>('mock-pedaling');
  const cadenceInput = element<HTMLInputElement>('mock-cadence');
  const powerInput = element<HTMLInputElement>('mock-power');
  const resistanceInput = element<HTMLInputElement>('mock-resistance');
  const heartRateInput = element<HTMLInputElement>('mock-hr');
  const heartRateConnectedInput = element<HTMLInputElement>('mock-hr-connected');
  const autoInput = element<HTMLInputElement>('mock-auto');
  const cadenceValue = element<HTMLElement>('mock-cadence-value');
  const powerValue = element<HTMLElement>('mock-power-value');
  const resistanceValue = element<HTMLElement>('mock-resistance-value');
  const heartRateValue = element<HTMLElement>('mock-hr-value');
  const zoneDot = element<HTMLElement>('mock-zone-dot');
  const zoneLabel = element<HTMLElement>('mock-zone');

  let elapsed = 0;
  let distance = 0;
  let energy = 0;
  let lastSample = performance.now();
  let stopped = false;

  function setPanelOpen(open: boolean): void {
    panel.hidden = !open;
    fab.hidden = open;
  }

  function updateReadouts(): void {
    cadenceValue.textContent = cadenceInput.value;
    powerValue.textContent = powerInput.value;
    resistanceValue.textContent = resistanceInput.value;
    heartRateValue.textContent = heartRateInput.value;
  }

  function syncAutoMode(): void {
    const auto = autoInput.checked;
    cadenceInput.disabled = auto;
    powerInput.disabled = auto;
    heartRateInput.disabled = auto || !heartRateConnectedInput.checked;
  }

  cadenceInput.addEventListener('input', updateReadouts);
  powerInput.addEventListener('input', updateReadouts);
  resistanceInput.addEventListener('input', updateReadouts);
  heartRateInput.addEventListener('input', updateReadouts);
  autoInput.addEventListener('change', syncAutoMode);
  heartRateConnectedInput.addEventListener('change', syncAutoMode);
  fab.addEventListener('click', () => setPanelOpen(true));
  close.addEventListener('click', () => setPanelOpen(false));

  setPanelOpen(true);
  updateReadouts();
  syncAutoMode();

  const timer = window.setInterval(() => {
    if (stopped) return;

    const now = performance.now();
    const dt = Math.min(0.5, (now - lastSample) / 1000);
    lastSample = now;

    const pedaling = pedalingInput.checked;
    let cadence = Number(cadenceInput.value);
    let power = Number(powerInput.value);
    let heartRate = Number(heartRateInput.value);
    const resistance = Number(resistanceInput.value);

    if (autoInput.checked) {
      const t = now / 1000;
      cadence = 70 + 35 * Math.sin(t * 0.4);
      power = Math.round(160 + 100 * Math.sin(t * 0.4 + 0.6));
      heartRate = Math.round(128 + 32 * Math.sin(t * 0.25));
      cadenceInput.value = String(Math.round(cadence));
      powerInput.value = String(power);
      heartRateInput.value = String(heartRate);
      updateReadouts();
    }

    if (!pedaling) {
      cadence = 0;
      power = 0;
    }

    const heartRateConnected = heartRateConnectedInput.checked;
    const maxHr = maxHeartRate(loadAge());
    const zone = heartRateZone(heartRate, maxHr);
    const [zoneLow, zoneHigh] = heartRateZoneRange(zone, maxHr);
    if (heartRateConnected) {
      zoneDot.style.background = zoneColor(zone);
      zoneLabel.textContent =
        zone === 0
          ? `Below zone 1 · under ${Math.round(maxHr * 0.5)} bpm`
          : `Zone ${zone} · ${zoneLow}–${zoneHigh} bpm`;
    } else {
      zoneDot.style.background = '#898781';
      zoneLabel.textContent = 'No heart rate · rainbow follows cadence';
    }

    const speed = cadence * SPEED_PER_RPM;

    if (pedaling) {
      elapsed += dt;
      distance += (speed / 3.6) * dt;
      energy += (power * dt) / 1046;
    }

    onSample({
      activity: pedaling ? 'riding' : 'idle',
      data: {
        instantaneousSpeed: Number(speed.toFixed(2)),
        instantaneousCadence: Number(cadence.toFixed(1)),
        instantaneousPower: Math.round(power),
        resistanceLevel: resistance,
        heartRate: heartRateConnected ? Math.round(heartRate) : undefined,
        totalDistance: Math.round(distance),
        totalEnergy: Math.round(energy),
        elapsedTime: Math.round(elapsed),
      },
    });
  }, 100);

  return {
    stop() {
      stopped = true;
      window.clearInterval(timer);
      panel.hidden = true;
      fab.hidden = true;
    },
    hide() {
      panel.hidden = true;
      fab.hidden = false;
    },
  };
}
