/** Canvas sizing and device-pixel-ratio helpers shared by renderers. */

export function devicePixelRatio(cap: number): number {
  return Math.min(window.devicePixelRatio || 1, cap);
}

export interface Canvas2DSurface {
  context: CanvasRenderingContext2D;
  /** CSS pixels. */
  width: number;
  /** CSS pixels. */
  height: number;
}

/**
 * Size a 2D canvas backing store to its displayed size at the capped DPR and
 * scale the context so drawing stays in CSS pixels.
 */
export function fitCanvasToDisplay(
  canvas: HTMLCanvasElement,
  pixelRatioCap: number,
): Canvas2DSurface | undefined {
  const context = canvas.getContext('2d');
  if (!context) return undefined;

  const width = canvas.clientWidth || window.innerWidth;
  const height = canvas.clientHeight || window.innerHeight;
  const dpr = devicePixelRatio(pixelRatioCap);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { context, width, height };
}
