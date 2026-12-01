/**
 * Contract between the app and a ride renderer.
 *
 * Implementations smooth motion internally, so callers may push raw telemetry
 * at notification rates. Grade is a rise/run fraction; renderers clamp and
 * apply their own visual exaggeration.
 */
export interface RideRenderer {
  setMotion(speedKmh: number, cadenceRpm: number, distanceM?: number): void;
  setHeartRate(bpm: number | undefined, maxHr: number): void;
  setGrade(grade: number): void;
  /** Begin the animation loop. Safe to call repeatedly. */
  start(): void;
  /** Pause the animation loop while preserving scene state. */
  stop(): void;
  /** Return inputs to idle: no motion, no distance, no heart rate, flat grade. */
  reset(): void;
  /** Stop the loop and release GPU resources. */
  destroy(): void;
}

/** Renderer used when WebGL is unavailable or scene startup fails. */
export class NullRideRenderer implements RideRenderer {
  setMotion(): void {}
  setHeartRate(): void {}
  setGrade(): void {}
  start(): void {}
  stop(): void {}
  reset(): void {}
  destroy(): void {}
}
