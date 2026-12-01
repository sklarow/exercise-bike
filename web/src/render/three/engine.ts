/**
 * Three.js ride scene composition. Renderer, camera, and animation loop live
 * here; road features, effects, and colour policy live in sibling modules.
 *
 * Distance drives the camera position; speed and cadence are smoothed so 1 Hz
 * bike packets don't make the motion jumpy. The road's slope is a
 * camera-relative elevation warp fed by resistance.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import {
  elevationLiftAt,
  GRADE_MAX,
  GRADE_MIN,
} from '../../../../src/domain/elevation/grade';
import { heartRateIntensity } from '../../../../src/domain/metrics/heart-rate';
import { RIDE_RENDER_CONFIG } from '../../config/render.config';
import type { ThemeTokens } from '../../theme/config';
import { devicePixelRatio } from '../effects/canvas-surface';
import {
  prefersReducedMotion,
  watchReducedMotion,
} from '../effects/motion-preference';
import { createRafLoop } from '../effects/raf-loop';
import type { RideRenderer } from '../ride-renderer';
import { createElevationWarp } from './elevation';
import { createMilestones } from './milestones';
import { RideMotion } from './motion';
import { ScenePalette } from './palette';
import { lateral, pathX } from './path';
import { createPoles } from './poles';
import { createRoad } from './road';
import { createSky } from './sky';
import { createSpeedStreaks } from './streaks';
import { createGround3D } from './terrain';
import { resolveWaveSource, SunriseWaves } from './waves';

const {
  trackLength: TRACK_LENGTH,
  roadHalfWidth: ROAD_HALF_WIDTH,
  cameraHeight: CAMERA_HEIGHT,
  lookAhead: LOOK_AHEAD,
  extension: EXTENSION,
  fogDensity: FOG_DENSITY,
  cameraFov: CAMERA_FOV,
  cameraNear: CAMERA_NEAR,
  cameraFar: CAMERA_FAR,
  cameraLookY: CAMERA_LOOK_Y,
  toneMappingExposure: TONE_MAPPING_EXPOSURE,
  pixelRatioCap: PIXEL_RATIO_CAP,
  maxDeltaSeconds: MAX_DELTA_SECONDS,
  fallbackFrameSeconds: FALLBACK_FRAME_SECONDS,
  grade: GRADE_VIEW,
  bloom: BLOOM,
  heart: HEART,
  sunriseWaves: WAVES,
} = RIDE_RENDER_CONFIG;

export interface RoadSceneOptions {
  /** Resolved theme tokens; the renderer never reads global app state. */
  tokens: ThemeTokens;
}

function disposeMaterial(material: THREE.Material): void {
  for (const value of Object.values(material)) {
    if (value instanceof THREE.Texture) value.dispose();
  }
  material.dispose();
}

function disposeScene(root: THREE.Object3D): void {
  root.traverse((object) => {
    const renderable = object as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    renderable.geometry?.dispose();
    const material = renderable.material;
    if (Array.isArray(material)) {
      material.forEach(disposeMaterial);
    } else if (material) {
      disposeMaterial(material);
    }
  });
}

export function createRoad3D(
  canvas: HTMLCanvasElement,
  options: RoadSceneOptions,
): RideRenderer {
  const theme = options.tokens;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = TONE_MAPPING_EXPOSURE;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(theme.render.sceneBackground);
  scene.fog = new THREE.FogExp2(theme.render.sceneFog, FOG_DENSITY);

  const camera = new THREE.PerspectiveCamera(
    CAMERA_FOV,
    1,
    CAMERA_NEAR,
    CAMERA_FAR,
  );
  const elevationWarp = createElevationWarp(TRACK_LENGTH);

  const groundPath = {
    halfWidth: ROAD_HALF_WIDTH,
    trackLength: TRACK_LENGTH,
    endZ: TRACK_LENGTH + EXTENSION,
    pathX,
    lateral,
  };
  const ground = createGround3D(groundPath, elevationWarp, theme.render);
  const road = createRoad(elevationWarp, theme.render);
  const poles = createPoles(elevationWarp, theme.render);
  const streaks = createSpeedStreaks(theme.render);
  const milestones = createMilestones(elevationWarp, theme.render);
  const sky = createSky(theme.render);

  scene.add(
    ground,
    road.group,
    poles.mesh,
    streaks.mesh,
    milestones.group,
    sky.group,
  );

  const palette = new ScenePalette(
    {
      leftEdgeMaterial: road.leftEdgeMaterial,
      rightEdgeMaterial: road.rightEdgeMaterial,
      poleMaterial: poles.material,
      streaks,
      skyMaterial: sky.material,
    },
    theme,
  );

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(1, 1),
    BLOOM.strength,
    BLOOM.radius,
    BLOOM.threshold,
  );
  composer.addPass(bloom);

  const motion = new RideMotion();
  const sunriseWaves = new SunriseWaves(WAVES);
  sky.material.uniforms.waveProgress.value = sunriseWaves.progress;
  motion.setReducedMotion(prefersReducedMotion());
  const stopWatchingMotion = watchReducedMotion((reduced) => {
    motion.setReducedMotion(reduced);
  });

  let heartRate = 0;
  let maxHr = 0;
  let hasHeartRate = false;
  let heartPhase = 0;

  let width = 0;
  let height = 0;
  let pixelRatio = 0;

  function resize(): void {
    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    const nextRatio = devicePixelRatio(PIXEL_RATIO_CAP);
    if (
      nextWidth === width &&
      nextHeight === height &&
      nextRatio === pixelRatio
    ) {
      return;
    }

    width = nextWidth;
    height = nextHeight;
    pixelRatio = nextRatio;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  }

  function update(dt: number): void {
    motion.update(dt);

    const intensity = hasHeartRate
      ? heartRateIntensity(heartRate, maxHr)
      : 0;
    const heartRateActive = hasHeartRate && heartRate > 0;
    const waveSource = resolveWaveSource(
      heartRateActive ? heartRate : undefined,
      motion.cadence,
    );
    const beatSource = heartRateActive
      ? heartRate
      : Math.max(0, motion.cadence);
    heartPhase = (heartPhase + (Math.max(0, beatSource) / 60) * dt) % 1;
    const beat = 0.5 + 0.5 * Math.cos(heartPhase * Math.PI * 2);
    const amount = hasHeartRate
      ? HEART.beatIntensityBase + HEART.beatIntensityRange * intensity
      : HEART.noSignalBeatAmount;
    bloom.strength = BLOOM.strength * (1 - amount + amount * beat);

    palette.update(dt, motion.cadence);
    sunriseWaves.update(dt, waveSource, heartPhase);

    const z = motion.distance % TRACK_LENGTH;
    elevationWarp.grade.value = motion.grade;
    elevationWarp.cameraZ.value = z;
    camera.position.set(pathX(z), CAMERA_HEIGHT, z);
    const ahead = z + LOOK_AHEAD;
    const lookLift =
      elevationLiftAt(ahead, z, motion.grade, TRACK_LENGTH) *
      GRADE_VIEW.cameraFollow;
    camera.lookAt(pathX(ahead), lookLift + CAMERA_LOOK_Y, ahead);
    milestones.update(motion.distance, z, motion.grade, camera);
    sky.group.position.copy(camera.position);
    streaks.update(dt, z, motion.speed, motion.grade);
  }

  function draw(): void {
    resize();
    if (width === 0 || height === 0) return;
    composer.render();
  }

  let lastFrame = 0;
  const loop = createRafLoop((now) => {
    const delta =
      lastFrame === 0 ? FALLBACK_FRAME_SECONDS : (now - lastFrame) / 1000;
    lastFrame = now;
    update(Math.min(MAX_DELTA_SECONDS, delta));
    draw();
  });

  return {
    setMotion(speedKmh, cadenceRpm, distanceM) {
      motion.setMotion(speedKmh, cadenceRpm, distanceM);
    },
    setHeartRate(bpm, maxHeartRate) {
      if (bpm !== undefined && Number.isFinite(bpm) && maxHeartRate > 0) {
        hasHeartRate = true;
        heartRate = bpm;
        maxHr = maxHeartRate;
        palette.setHeartRate(bpm, maxHeartRate);
      } else {
        hasHeartRate = false;
        palette.clearHeartRate();
      }
    },
    setGrade(grade) {
      const physical = Number.isFinite(grade)
        ? Math.min(GRADE_MAX, Math.max(GRADE_MIN, grade))
        : 0;
      motion.setGrade(physical * GRADE_VIEW.visualScale);
    },
    start() {
      lastFrame = 0;
      loop.start();
    },
    stop() {
      loop.stop();
    },
    reset() {
      hasHeartRate = false;
      heartPhase = 0;
      sunriseWaves.reset();
      palette.clearHeartRate();
      motion.reset();
    },
    destroy() {
      loop.stop();
      stopWatchingMotion();
      disposeScene(scene);
      composer.dispose();
      renderer.dispose();
    },
  };
}
