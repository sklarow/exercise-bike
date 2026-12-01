import type { HeartRateOrigin } from '../../../src/services/telemetry-controller';
import type { ViewState } from './types';

export interface ResolvedHeartRate {
  bpm?: number;
  origin?: HeartRateOrigin;
}

/**
 * Effective HR shown in the HUD and fed to the renderer. A connected bike
 * snapshot wins; a live strap reading keeps HR visible when the bike is off or
 * disconnected. Stale bike HR is ignored after a disconnect.
 */
export function resolveHeartRate(state: ViewState): ResolvedHeartRate {
  const bikeHeartRate =
    state.connection === 'connected' ? state.bike?.heartRate : undefined;
  if (bikeHeartRate !== undefined) {
    return {
      bpm: bikeHeartRate,
      origin: state.heartRateOrigin ?? 'bike',
    };
  }

  const strapHeartRate =
    state.strap?.connection === 'connected' ? state.strap.bpm : undefined;
  if (strapHeartRate !== undefined) {
    return { bpm: strapHeartRate, origin: 'strap' };
  }

  return {};
}
