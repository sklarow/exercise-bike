import { HEART_RATE_CONFIG } from '../../../src/config/heart-rate.config';
import {
  heartRateZone,
  heartRateZoneRange,
  maxHeartRate,
} from '../../../src/domain/metrics/heart-rate';
import type {
  SimulationControls,
  SimulationInputs,
} from '../../../src/ports/simulation';
import { zoneColor } from '../theme/zone-colors';

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

/** Dev-only simulation panel bound to a SimulationControls port. */
export class SimulationPanel {
  private readonly panel = element<HTMLElement>('mock-panel');
  private readonly fab = element<HTMLButtonElement>('mock-fab');
  private readonly close = element<HTMLButtonElement>('mock-close');
  private readonly pedaling = element<HTMLInputElement>('mock-pedaling');
  private readonly cadence = element<HTMLInputElement>('mock-cadence');
  private readonly power = element<HTMLInputElement>('mock-power');
  private readonly resistance = element<HTMLInputElement>('mock-resistance');
  private readonly heartRate = element<HTMLInputElement>('mock-hr');
  private readonly heartRateConnected =
    element<HTMLInputElement>('mock-hr-connected');
  private readonly strapConnected =
    element<HTMLInputElement>('mock-strap-connected');
  private readonly auto = element<HTMLInputElement>('mock-auto');
  private readonly cadenceValue = element<HTMLElement>(
    'mock-cadence-value',
  );
  private readonly powerValue = element<HTMLElement>('mock-power-value');
  private readonly resistanceValue = element<HTMLElement>(
    'mock-resistance-value',
  );
  private readonly heartRateValue = element<HTMLElement>('mock-hr-value');
  private readonly zoneDot = element<HTMLElement>('mock-zone-dot');
  private readonly zoneLabel = element<HTMLElement>('mock-zone');
  private readonly unsubscribe: () => void;
  private disposed = false;

  constructor(
    private readonly controls: SimulationControls,
    private readonly getAge: () => number,
  ) {
    this.unsubscribe = controls.subscribeControls((inputs) => {
      this.render(inputs);
    });
    this.panel.addEventListener('input', this.onInput);
    this.panel.addEventListener('change', this.onInput);
    this.fab.addEventListener('click', this.open);
    this.close.addEventListener('click', this.hide);
    this.setOpen(true);
    this.render(controls.getInputs());
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubscribe();
    this.panel.removeEventListener('input', this.onInput);
    this.panel.removeEventListener('change', this.onInput);
    this.fab.removeEventListener('click', this.open);
    this.close.removeEventListener('click', this.hide);
    this.panel.hidden = true;
    this.fab.hidden = true;
  }

  private readonly onInput = (): void => {
    const inputs: SimulationInputs = {
      pedaling: this.pedaling.checked,
      cadenceRpm: Number(this.cadence.value),
      powerW: Number(this.power.value),
      resistance: Number(this.resistance.value),
      heartRateConnected: this.heartRateConnected.checked,
      heartRateBpm: Number(this.heartRate.value),
      strapConnected: this.strapConnected.checked,
      autoVary: this.auto.checked,
    };
    this.controls.setInputs(inputs);
    this.syncDisabled(inputs);
  };

  private readonly open = (): void => this.setOpen(true);
  private readonly hide = (): void => this.setOpen(false);

  private setOpen(open: boolean): void {
    this.panel.hidden = !open;
    this.fab.hidden = open;
  }

  private render(inputs: SimulationInputs): void {
    this.pedaling.checked = inputs.pedaling;
    this.cadence.value = String(inputs.cadenceRpm);
    this.power.value = String(inputs.powerW);
    this.resistance.value = String(inputs.resistance);
    this.heartRate.value = String(inputs.heartRateBpm);
    this.heartRateConnected.checked = inputs.heartRateConnected;
    this.strapConnected.checked = inputs.strapConnected;
    this.auto.checked = inputs.autoVary;
    this.cadenceValue.textContent = String(inputs.cadenceRpm);
    this.powerValue.textContent = String(inputs.powerW);
    this.resistanceValue.textContent = String(inputs.resistance);
    this.heartRateValue.textContent = String(inputs.heartRateBpm);
    this.syncDisabled(inputs);
    this.renderZone(inputs);
  }

  private syncDisabled(inputs: SimulationInputs): void {
    this.cadence.disabled = inputs.autoVary;
    this.power.disabled = inputs.autoVary;
    this.heartRate.disabled =
      inputs.autoVary ||
      (!inputs.heartRateConnected && !inputs.strapConnected);
  }

  private renderZone(inputs: SimulationInputs): void {
    const maxHr = maxHeartRate(this.getAge());
    if (!inputs.heartRateConnected && !inputs.strapConnected) {
      this.zoneDot.style.background = zoneColor(0);
      this.zoneLabel.textContent = 'No heart rate · rainbow follows cadence';
      return;
    }
    const zone = heartRateZone(inputs.heartRateBpm, maxHr);
    const [zoneLow, zoneHigh] = heartRateZoneRange(zone, maxHr);
    this.zoneDot.style.background = zoneColor(zone);
    this.zoneLabel.textContent =
      zone === 0
        ? `Below zone 1 · under ${Math.round(
            maxHr * HEART_RATE_CONFIG.zoneThresholds[0],
          )} bpm`
        : `Zone ${zone} · ${zoneLow}–${zoneHigh} bpm`;
  }
}
