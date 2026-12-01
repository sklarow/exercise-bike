/**
 * Scene colour policy: heart-rate zone colours when a strap is present,
 * otherwise a cadence-driven rainbow across the neon surfaces.
 */
import * as THREE from 'three';

import { RIDE_RENDER_CONFIG } from '../../config/render.config';
import type { ThemeTokens } from '../../theme/config';
import { heartRateColor } from '../../theme/zone-colors';

const { rainbow: RAINBOW, heart: HEART } = RIDE_RENDER_CONFIG;

export interface ScenePaletteTargets {
  leftEdgeMaterial: THREE.MeshBasicMaterial;
  rightEdgeMaterial: THREE.MeshBasicMaterial;
  poleMaterial: THREE.MeshBasicMaterial;
  streaks: { setColor(color: THREE.ColorRepresentation): void };
  skyMaterial: THREE.ShaderMaterial;
}

export class ScenePalette {
  private rainbowPhase: number = RAINBOW.initialPhase;
  private hasHeartRate = false;
  private readonly rainbowLeft = new THREE.Color();
  private readonly rainbowRight = new THREE.Color();

  constructor(
    private readonly targets: ScenePaletteTargets,
    private readonly tokens: ThemeTokens,
  ) {}

  get heartRateActive(): boolean {
    return this.hasHeartRate;
  }

  setHeartRate(bpm: number, maxHr: number): void {
    this.hasHeartRate = true;
    const primary = heartRateColor(bpm, maxHr, this.tokens);
    const secondary = heartRateColor(
      bpm + HEART.secondaryBpmOffset,
      maxHr,
      this.tokens,
    );
    this.targets.leftEdgeMaterial.color.set(primary);
    this.targets.rightEdgeMaterial.color.set(secondary);
    this.targets.poleMaterial.color
      .set(primary)
      .multiplyScalar(RAINBOW.poleScale);
    this.targets.streaks.setColor(primary);
    // Keep the sky tint well below the bloom threshold; the road and poles
    // carry the full zone colour.
    this.targets.skyMaterial.uniforms.horizonColor.value
      .set(primary)
      .multiplyScalar(RAINBOW.skyTint);
  }

  clearHeartRate(): void {
    this.hasHeartRate = false;
  }

  /** Paint the cadence rainbow while there is no heart-rate signal. */
  update(dt: number, cadence: number): void {
    if (this.hasHeartRate) return;

    // One hue sweep every ~7 revolutions, so it freezes when the rider stops
    // and quickens with cadence.
    this.rainbowPhase =
      (this.rainbowPhase +
        (Math.max(0, cadence) / 60) * dt * RAINBOW.cyclesPerRev) %
      1;
    this.rainbowLeft.setHSL(
      this.rainbowPhase,
      RAINBOW.saturation,
      RAINBOW.lightness,
    );
    this.rainbowRight.setHSL(
      (this.rainbowPhase + RAINBOW.secondaryOffset) % 1,
      RAINBOW.saturation,
      RAINBOW.lightness,
    );
    this.targets.leftEdgeMaterial.color.copy(this.rainbowLeft);
    this.targets.rightEdgeMaterial.color.copy(this.rainbowRight);
    this.targets.poleMaterial.color
      .copy(this.rainbowLeft)
      .multiplyScalar(RAINBOW.poleScale);
    this.targets.streaks.setColor(this.rainbowLeft);
    this.targets.skyMaterial.uniforms.horizonColor.value
      .copy(this.rainbowLeft)
      .multiplyScalar(RAINBOW.skyTint);
  }
}
