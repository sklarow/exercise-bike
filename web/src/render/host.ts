/**
 * Host for the ride renderer: lazy-loads the Three.js engine, falls back to a
 * null renderer when WebGL is unavailable or startup fails, and queues the
 * latest inputs until the renderer is ready.
 */
import { getThemeTokens } from '../theme/bridge';
import { NullRideRenderer, type RideRenderer } from './ride-renderer';

export type RideRendererFactory = (
  canvas: HTMLCanvasElement,
) => Promise<RideRenderer>;

export interface RideSceneHostOptions {
  canvas: HTMLCanvasElement;
  /** Test/alternate renderer factory; defaults to the lazy Three.js engine. */
  createRenderer?: RideRendererFactory;
  onError?: (error: unknown) => void;
}

function supportsWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') ?? probe.getContext('webgl');
    if (!gl) return false;
    // Release the probe context immediately; browsers cap live WebGL contexts.
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export class RideSceneHost implements RideRenderer {
  private renderer: RideRenderer = new NullRideRenderer();
  private ready = false;
  private destroyed = false;
  private running = false;

  private speed = 0;
  private cadence = 0;
  private distance?: number;
  private heartRate?: number;
  private maxHr = 0;
  private grade = 0;

  private readonly onError: (error: unknown) => void;

  constructor(private readonly options: RideSceneHostOptions) {
    this.onError =
      options.onError ??
      ((error) => console.warn('Ride scene unavailable', error));
    void this.init();
  }

  private async init(): Promise<void> {
    if (!supportsWebGL()) {
      console.warn('WebGL is not available; the ride scene cannot render.');
      return;
    }

    try {
      const create = this.options.createRenderer ?? this.loadRenderer;
      const renderer = await create(this.options.canvas);
      if (this.destroyed) {
        renderer.destroy();
        return;
      }

      this.renderer = renderer;
      this.ready = true;
      renderer.setMotion(this.speed, this.cadence, this.distance);
      renderer.setHeartRate(this.heartRate, this.maxHr);
      renderer.setGrade(this.grade);
      if (this.running) renderer.start();

      document.body.dataset.renderer = '3d';
      console.info('Ride scene: Three.js');
    } catch (error) {
      this.onError(error);
    }
  }

  private async loadRenderer(canvas: HTMLCanvasElement): Promise<RideRenderer> {
    const { createRoad3D } = await import('./three/engine');
    return createRoad3D(canvas, { tokens: getThemeTokens() });
  }

  setMotion(speedKmh: number, cadenceRpm: number, distanceM?: number): void {
    this.speed = speedKmh;
    this.cadence = cadenceRpm;
    this.distance = distanceM;
    if (this.ready) this.renderer.setMotion(speedKmh, cadenceRpm, distanceM);
  }

  setHeartRate(bpm: number | undefined, maxHr: number): void {
    this.heartRate = bpm;
    this.maxHr = maxHr;
    if (this.ready) this.renderer.setHeartRate(bpm, maxHr);
  }

  setGrade(grade: number): void {
    this.grade = grade;
    if (this.ready) this.renderer.setGrade(grade);
  }

  start(): void {
    this.running = true;
    if (this.ready) this.renderer.start();
  }

  stop(): void {
    this.running = false;
    if (this.ready) this.renderer.stop();
  }

  reset(): void {
    this.speed = 0;
    this.cadence = 0;
    this.distance = undefined;
    this.heartRate = undefined;
    this.maxHr = 0;
    this.grade = 0;
    if (this.ready) this.renderer.reset();
  }

  destroy(): void {
    this.destroyed = true;
    this.running = false;
    this.renderer.destroy();
  }
}
