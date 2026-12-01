/** Road-centreline math shared by the road, ground, and roadside features. */
import { RIDE_RENDER_CONFIG } from '../../config/render.config';

const { path: PATH } = RIDE_RENDER_CONFIG;

export function pathX(z: number): number {
  return (
    PATH.broadAmplitude *
      Math.sin((z / PATH.broadWaveLength) * Math.PI * 2) +
    PATH.detailAmplitude *
      Math.sin((z / PATH.detailWaveLength) * Math.PI * 2)
  );
}

export function pathTangentX(z: number): number {
  return (
    PATH.broadAmplitude *
      ((Math.PI * 2) / PATH.broadWaveLength) *
      Math.cos((z / PATH.broadWaveLength) * Math.PI * 2) +
    PATH.detailAmplitude *
      ((Math.PI * 2) / PATH.detailWaveLength) *
      Math.cos((z / PATH.detailWaveLength) * Math.PI * 2)
  );
}

/** Horizontal unit normal, pointing to the road's left. */
export function lateral(z: number): { x: number; z: number } {
  const dx = pathTangentX(z);
  const length = Math.hypot(1, dx) || 1;
  return { x: 1 / length, z: -dx / length };
}

/** Distance sign label: metres below 1 km, then whole or 0.1 km. */
export function formatMilestone(meters: number): string {
  if (meters >= 1000) {
    const km = meters / 1000;
    return Number.isInteger(km) ? `${km} km` : `${km.toFixed(1)} km`;
  }
  return `${Math.round(meters)} m`;
}
