export function finite(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

export function inRange(value: number, min: number, max: number): boolean {
  return value >= min && value <= max;
}

export function smoothstep(
  edge0: number,
  edge1: number,
  value: number,
): number {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Full credit at the target, fading linearly to zero at `tolerance`. */
export function linearFade(distance: number, tolerance: number): number {
  if (!(tolerance > 0)) return distance === 0 ? 1 : 0;
  return clamp01(1 - distance / tolerance);
}
