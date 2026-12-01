/**
 * Smoothed ride motion independent of Three.js.
 *
 * Telemetry arrives at ~1 Hz, so speed and cadence ease towards their targets,
 * distance advances from the smoothed speed and reconciles to measured
 * distance, and grade eases separately. Reduced motion scales only the
 * distance step, so the camera still responds but travels more slowly.
 */
import { RIDE_RENDER_CONFIG } from '../../config/render.config';

export interface RideMotionConfig {
  speedAccelTau: number;
  speedBrakeTau: number;
  cadenceAccelTau: number;
  cadenceBrakeTau: number;
  distanceCatchupTau: number;
  distanceSnap: number;
  catchupMinSpeed: number;
  gradeTau: number;
  reducedMotionScale: number;
}

const DEFAULT_CONFIG: RideMotionConfig = {
  ...RIDE_RENDER_CONFIG.smoothing,
  reducedMotionScale: RIDE_RENDER_CONFIG.reducedMotionScale,
};

export class RideMotion {
  private targetSpeed = 0;
  private targetCadence = 0;
  private targetDistance = 0;
  private hasDistance = false;
  private displaySpeed = 0;
  private displayCadence = 0;
  private displayDistance = 0;
  private targetGrade = 0;
  private displayGrade = 0;
  private motionScale = 1;

  constructor(private readonly config: RideMotionConfig = DEFAULT_CONFIG) {}

  get speed(): number {
    return this.displaySpeed;
  }

  get cadence(): number {
    return this.displayCadence;
  }

  get distance(): number {
    return this.displayDistance;
  }

  /** Visual grade (physical grade already scaled by the caller). */
  get grade(): number {
    return this.displayGrade;
  }

  setMotion(speedKmh: number, cadenceRpm: number, distanceM?: number): void {
    this.targetSpeed = Math.max(
      0,
      Number.isFinite(speedKmh) ? speedKmh : 0,
    );
    this.targetCadence = Math.max(
      0,
      Number.isFinite(cadenceRpm) ? cadenceRpm : 0,
    );
    if (distanceM !== undefined && Number.isFinite(distanceM)) {
      this.targetDistance = Math.max(0, distanceM);
      this.hasDistance = true;
    } else {
      this.hasDistance = false;
    }
  }

  setGrade(grade: number): void {
    this.targetGrade = Number.isFinite(grade) ? grade : 0;
  }

  setReducedMotion(reduced: boolean): void {
    this.motionScale = reduced ? this.config.reducedMotionScale : 1;
  }

  /** Drop targets to idle; display values ease down on the next updates. */
  reset(): void {
    this.targetSpeed = 0;
    this.targetCadence = 0;
    this.targetGrade = 0;
    this.hasDistance = false;
  }

  update(dt: number): void {
    if (!(dt > 0)) return;

    // Ease into speed changes and coast more gently when slowing down.
    const speedTau =
      this.targetSpeed > this.displaySpeed
        ? this.config.speedAccelTau
        : this.config.speedBrakeTau;
    this.displaySpeed +=
      (this.targetSpeed - this.displaySpeed) *
      (1 - Math.exp(-dt / speedTau));

    const cadenceTau =
      this.targetCadence > this.displayCadence
        ? this.config.cadenceAccelTau
        : this.config.cadenceBrakeTau;
    this.displayCadence +=
      (this.targetCadence - this.displayCadence) *
      (1 - Math.exp(-dt / cadenceTau));

    // Advance the road from the smoothed speed so 1 Hz distance packets do not
    // make the camera pulse. Measured distance corrects drift once moving, and
    // large jumps (session reset / first packet) snap.
    const motionStep =
      (Math.max(0, this.displaySpeed) / 3.6) * this.motionScale * dt;
    if (this.hasDistance) {
      this.displayDistance += motionStep;
      const difference = this.targetDistance - this.displayDistance;
      if (Math.abs(difference) > this.config.distanceSnap) {
        this.displayDistance = this.targetDistance;
      } else if (
        difference > 0 &&
        this.displaySpeed > this.config.catchupMinSpeed
      ) {
        this.displayDistance +=
          difference *
          (1 - Math.exp(-dt / this.config.distanceCatchupTau));
      }
    } else {
      this.displayDistance += motionStep;
    }

    this.displayGrade +=
      (this.targetGrade - this.displayGrade) *
      (1 - Math.exp(-dt / this.config.gradeTau));
  }
}
