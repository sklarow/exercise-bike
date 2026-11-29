import { heartRateIntensity } from '../../../src/domain/metrics/heart-rate';
import { mixHex } from '../../../src/format/color';
import { getThemeTokens } from './bridge';
import type { ThemeTokens } from './config';

/** Discrete zone swatch; zone 0 uses the muted token. */
export function zoneColor(
  zone: number,
  tokens: ThemeTokens = getThemeTokens(),
): string {
  if (zone < 1 || zone > tokens.hrZones.length) return tokens.hrZoneMuted;
  return tokens.hrZones[zone - 1];
}

/** Continuous zone interpolation used by the HR readout and scene glow. */
export function heartRateColor(
  bpm: number,
  maxHr: number,
  tokens: ThemeTokens = getThemeTokens(),
): string {
  const position =
    heartRateIntensity(bpm, maxHr) * (tokens.hrZones.length - 1);
  const low = Math.floor(position);
  const high = Math.min(tokens.hrZones.length - 1, low + 1);
  return mixHex(
    tokens.hrZones[low],
    tokens.hrZones[high],
    position - low,
  );
}
