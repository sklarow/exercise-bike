/**
 * Three.js ride scene: a neon road with curves, roadside poles, distance
 * milestones, and heart-rate zone colouring. Without a heart-rate signal the
 * palette becomes a cadence-driven rainbow.
 *
 * Distance drives the camera position; speed/cadence are smoothed so the
 * 1 Hz bike packets don't make the motion jumpy. The road's slope is a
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
} from '../../src/domain/elevation/grade';
import { heartRateIntensity } from '../../src/domain/metrics/heart-rate';
import { smoothstep } from '../../src/format/numeric';
import {
  addRouteZAttribute,
  createElevationWarp,
  installFlatElevationWarp,
  installInstancedElevationWarp,
  type ElevationWarp,
} from './elevation-warp';
import { RIDE_RENDER_CONFIG } from './config/render.config';
import { createGround3D } from './ground3d';
import type { RideSceneHandle } from './ride-scene';
import { getThemeTokens } from './theme/bridge';
import type { RenderThemeTokens } from './theme/config';
import { heartRateColor } from './theme/zone-colors';

const {
  trackLength: TRACK_LENGTH,
  roadHalfWidth: ROAD_HALF_WIDTH,
  cameraHeight: CAMERA_HEIGHT,
  lookAhead: LOOK_AHEAD,
  geometryStep: GEOMETRY_STEP,
  extension: EXTENSION,
  edgeWidth: EDGE_WIDTH,
  edgeElevation: EDGE_ELEVATION,
  fogDensity: FOG_DENSITY,
  cameraFov: CAMERA_FOV,
  cameraNear: CAMERA_NEAR,
  cameraFar: CAMERA_FAR,
  cameraLookY: CAMERA_LOOK_Y,
  toneMappingExposure: TONE_MAPPING_EXPOSURE,
  pixelRatioCap: PIXEL_RATIO_CAP,
  maxDeltaSeconds: MAX_DELTA_SECONDS,
  fallbackFrameSeconds: FALLBACK_FRAME_SECONDS,
  reducedMotionScale: REDUCED_MOTION_SCALE,
  path: PATH,
  poles: POLES,
  milestones: MILESTONES,
  stars: STARS,
  streaks: STREAKS,
  smoothing: SMOOTHING,
  grade: GRADE_VIEW,
  rainbow: RAINBOW,
  heart: HEART,
  bloom: BLOOM,
  sky: SKY,
} = RIDE_RENDER_CONFIG;

function pathX(z: number): number {
  return (
    PATH.broadAmplitude *
      Math.sin((z / PATH.broadWaveLength) * Math.PI * 2) +
    PATH.detailAmplitude *
      Math.sin((z / PATH.detailWaveLength) * Math.PI * 2)
  );
}

function pathTangentX(z: number): number {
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
function lateral(z: number): { x: number; z: number } {
  const dx = pathTangentX(z);
  const length = Math.hypot(1, dx) || 1;
  return { x: 1 / length, z: -dx / length };
}

function formatMilestone(meters: number): string {
  if (meters >= 1000) {
    const km = meters / 1000;
    return Number.isInteger(km) ? `${km} km` : `${km.toFixed(1)} km`;
  }
  return `${Math.round(meters)} m`;
}

function buildRoadGeometry(): {
  road: THREE.BufferGeometry;
  leftEdge: THREE.BufferGeometry;
  rightEdge: THREE.BufferGeometry;
} {
  const roadPositions: number[] = [];
  const roadRouteZ: number[] = [];
  const leftEdge: number[] = [];
  const leftEdgeRouteZ: number[] = [];
  const rightEdge: number[] = [];
  const rightEdgeRouteZ: number[] = [];
  const roadIndices: number[] = [];
  const edgeIndices: number[] = [];
  const edgeWidth = EDGE_WIDTH;
  const end = TRACK_LENGTH + EXTENSION;

  let row = 0;
  for (let z = 0; z <= end; z += GEOMETRY_STEP) {
    const x = pathX(z);
    const normal = lateral(z);
    const lx = x + normal.x * ROAD_HALF_WIDTH;
    const lz = z + normal.z * ROAD_HALF_WIDTH;
    const rx = x - normal.x * ROAD_HALF_WIDTH;
    const rz = z - normal.z * ROAD_HALF_WIDTH;

    roadPositions.push(lx, 0, lz, rx, 0, rz);
    roadRouteZ.push(z, z);
    leftEdge.push(
      lx,
      EDGE_ELEVATION,
      lz,
      lx + normal.x * edgeWidth,
      EDGE_ELEVATION,
      lz + normal.z * edgeWidth,
    );
    leftEdgeRouteZ.push(z, z);
    rightEdge.push(
      rx,
      EDGE_ELEVATION,
      rz,
      rx - normal.x * edgeWidth,
      EDGE_ELEVATION,
      rz - normal.z * edgeWidth,
    );
    rightEdgeRouteZ.push(z, z);

    if (row > 0) {
      const a = (row - 1) * 2;
      const b = row * 2;
      roadIndices.push(a, b, a + 1, a + 1, b, b + 1);
      edgeIndices.push(a, b, a + 1, a + 1, b, b + 1);
    }
    row += 1;
  }

  const makeGeometry = (
    positions: number[],
    indices: number[],
    routeZ: number[],
  ): THREE.BufferGeometry => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    addRouteZAttribute(geometry, routeZ);
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  };

  return {
    road: makeGeometry(roadPositions, roadIndices, roadRouteZ),
    leftEdge: makeGeometry(leftEdge, edgeIndices, leftEdgeRouteZ),
    rightEdge: makeGeometry(rightEdge, edgeIndices, rightEdgeRouteZ),
  };
}

function buildPoles(
  warp: ElevationWarp,
  render: RenderThemeTokens,
): THREE.InstancedMesh {
  const geometry = new THREE.CylinderGeometry(
    POLES.radius,
    POLES.radius,
    POLES.height,
    POLES.radialSegments,
  );
  const material = new THREE.MeshBasicMaterial({
    color: render.pole,
    toneMapped: false,
  });
  const slots =
    (Math.floor((TRACK_LENGTH + EXTENSION) / POLES.interval) + 1) * 2;
  const mesh = new THREE.InstancedMesh(geometry, material, slots);
  const matrix = new THREE.Matrix4();
  const routeZ: number[] = [];
  let index = 0;

  for (let z = 0; z <= TRACK_LENGTH + EXTENSION; z += POLES.interval) {
    const x = pathX(z);
    const normal = lateral(z);
    for (const side of [-1, 1]) {
      const px = x + normal.x * (ROAD_HALF_WIDTH + POLES.shoulderOffset) * side;
      const pz = z + normal.z * (ROAD_HALF_WIDTH + POLES.shoulderOffset) * side;
      matrix.makeTranslation(px, POLES.centerY, pz);
      mesh.setMatrixAt(index, matrix);
      routeZ.push(z);
      index += 1;
    }
  }

  mesh.count = index;
  mesh.instanceMatrix.needsUpdate = true;
  addRouteZAttribute(geometry, routeZ, true);
  installInstancedElevationWarp(material, warp);
  mesh.frustumCulled = false;
  return mesh;
}

function makeSignTexture(
  label: string,
  color: string,
  big: boolean,
  render: RenderThemeTokens,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = MILESTONES.textureWidth;
  canvas.height = MILESTONES.textureHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available for the sign.');

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = render.signSurface;
  ctx.strokeStyle = color;
  ctx.lineWidth = big
    ? MILESTONES.strokeWidthMajor
    : MILESTONES.strokeWidthMinor;
  ctx.beginPath();
  ctx.roundRect(
    MILESTONES.textureInset,
    MILESTONES.textureInset,
    canvas.width - MILESTONES.textureInset * 2,
    canvas.height - MILESTONES.textureInset * 2,
    MILESTONES.textureCornerRadius,
  );
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.font = `${MILESTONES.fontWeight} ${
    big ? MILESTONES.fontMajor : MILESTONES.fontMinor
  }px ${MILESTONES.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    label,
    canvas.width / 2,
    canvas.height / 2 + MILESTONES.textOffsetY,
  );

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

interface MilestoneSign {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  baseZ: number;
  color: string;
  big: boolean;
}

function buildMilestones(
  warp: ElevationWarp,
  render: RenderThemeTokens,
): {
  signs: MilestoneSign[];
  poles: THREE.InstancedMesh;
} {
  const signs: MilestoneSign[] = [];
  const geometry = new THREE.CylinderGeometry(
    MILESTONES.poleRadius,
    MILESTONES.poleRadius,
    MILESTONES.poleHeight,
    MILESTONES.poleRadialSegments,
  );
  const material = new THREE.MeshBasicMaterial({
    color: render.milestonePole,
    toneMapped: false,
  });
  const count = Math.floor(TRACK_LENGTH / MILESTONES.interval) * 2 + 2;
  const poles = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  const routeZ: number[] = [];
  let index = 0;

  for (let z = MILESTONES.interval; z < TRACK_LENGTH; z += MILESTONES.interval) {
    const x = pathX(z);
    const normal = lateral(z);
    const rank =
      z % MILESTONES.majorInterval === 0
        ? 3
        : z % MILESTONES.minorInterval === 0
          ? 2
          : 1;
    const signColor =
      rank === 3
        ? render.signMajor
        : rank === 2
          ? render.signMinor
          : render.signDefault;

    for (const side of [-1, 1]) {
      const px = x + normal.x * (ROAD_HALF_WIDTH + MILESTONES.poleOffset) * side;
      const pz = z + normal.z * (ROAD_HALF_WIDTH + MILESTONES.poleOffset) * side;
      matrix.makeTranslation(px, MILESTONES.poleY, pz);
      poles.setMatrixAt(index, matrix);
      color.set(signColor);
      poles.setColorAt(index, color);
      routeZ.push(z);
      index += 1;
    }

    const material = new THREE.SpriteMaterial({
      map: makeSignTexture(formatMilestone(z), signColor, rank === 3, render),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    });
    const sprite = new THREE.Sprite(material);
    const scale =
      rank === 3
        ? MILESTONES.scaleMajor
        : rank === 2
          ? MILESTONES.scaleMinor
          : MILESTONES.scaleDefault;
    sprite.scale.set(scale, scale * MILESTONES.spriteAspect, 1);
    // Hang the sign over the road centre so it reads between the two marker
    // poles instead of floating off the left shoulder.
    sprite.position.set(x, MILESTONES.spriteY, z);
    sprite.visible = false;
    sprite.renderOrder = MILESTONES.renderOrder;
    signs.push({ sprite, material, baseZ: z, color: signColor, big: rank === 3 });
  }

  poles.count = index;
  poles.instanceMatrix.needsUpdate = true;
  if (poles.instanceColor) poles.instanceColor.needsUpdate = true;
  addRouteZAttribute(geometry, routeZ, true);
  installInstancedElevationWarp(material, warp);
  poles.frustumCulled = false;
  return { signs, poles };
}

function buildStars(render: RenderThemeTokens): THREE.Points {
  const positions = new Float32Array(STARS.count * 3);
  for (let i = 0; i < STARS.count; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * STARS.xSpread;
    positions[i * 3 + 1] = STARS.yMin + Math.random() * STARS.ySpread;
    positions[i * 3 + 2] = (Math.random() + STARS.zOffset) * STARS.zSpread;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: render.star,
    size: STARS.size,
    sizeAttenuation: true,
    fog: false,
  });
  return new THREE.Points(geometry, material);
}

interface Streak {
  ahead: number;
  offset: number;
  height: number;
  length: number;
}

/**
 * Decorative roadside speed streaks. They close faster than the road surface,
 * which raises perceived speed without disturbing the distance mapping.
 */
function buildSpeedStreaks(render: RenderThemeTokens): {
  mesh: THREE.LineSegments;
  update: (
    dt: number,
    cameraZ: number,
    speedKmh: number,
    grade: number,
  ) => void;
  setColor: (color: THREE.ColorRepresentation) => void;
} {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(STREAKS.count * 2 * 3);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const material = new THREE.LineBasicMaterial({
    color: render.streak,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const mesh = new THREE.LineSegments(geometry, material);
  mesh.frustumCulled = false;

  const spawn = (): Streak => ({
    ahead: Math.random() * STREAKS.aheadSpread,
    offset:
      (Math.random() < 0.5 ? -1 : 1) *
      (ROAD_HALF_WIDTH +
        STREAKS.offsetClearance +
        Math.random() * STREAKS.offsetSpread),
    height: STREAKS.heightMin + Math.random() * STREAKS.heightSpread,
    length: STREAKS.lengthMin + Math.random() * STREAKS.lengthSpread,
  });
  const streaks: Streak[] = Array.from({ length: STREAKS.count }, spawn);

  function update(
    dt: number,
    cameraZ: number,
    speedKmh: number,
    grade: number,
  ): void {
    const speedMs = Math.max(0, speedKmh) / 3.6;
    const closing = speedMs * STREAKS.closingScale;
    material.opacity = Math.min(
      STREAKS.maxOpacity,
      (speedMs / STREAKS.opacitySpeedDivisor) * STREAKS.maxOpacity,
    );

    const attribute = geometry.getAttribute('position') as THREE.BufferAttribute;
    const array = attribute.array as Float32Array;

    for (let i = 0; i < STREAKS.count; i += 1) {
      const streak = streaks[i];
      streak.ahead -= closing * dt;
      if (streak.ahead < STREAKS.despawnZ) {
        Object.assign(streak, spawn());
        streak.ahead =
          STREAKS.respawnMin + Math.random() * STREAKS.respawnSpread;
        streak.offset =
          (Math.random() < 0.5 ? -1 : 1) *
          (ROAD_HALF_WIDTH +
            STREAKS.offsetClearance +
            Math.random() * STREAKS.offsetSpread);
      }

      const z1 = cameraZ + streak.ahead;
      const z2 = z1 + streak.length;
      const n1 = lateral(z1);
      const n2 = lateral(z2);
      const base = i * 6;
      array[base] = pathX(z1) + n1.x * streak.offset;
      array[base + 1] =
        elevationLiftAt(z1, cameraZ, grade, TRACK_LENGTH) + streak.height;
      array[base + 2] = z1 + n1.z * streak.offset;
      array[base + 3] = pathX(z2) + n2.x * streak.offset;
      array[base + 4] =
        elevationLiftAt(z2, cameraZ, grade, TRACK_LENGTH) + streak.height;
      array[base + 5] = z2 + n2.z * streak.offset;
    }

    attribute.needsUpdate = true;
  }

  return {
    mesh,
    update,
    setColor(color: THREE.ColorRepresentation) {
      material.color.set(color);
    },
  };
}

export function createRoad3D(canvas: HTMLCanvasElement): RideSceneHandle {
  const theme = getThemeTokens();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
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
  scene.add(
    createGround3D(
      {
        halfWidth: ROAD_HALF_WIDTH,
        trackLength: TRACK_LENGTH,
        endZ: TRACK_LENGTH + EXTENSION,
        pathX,
        lateral,
      },
      elevationWarp,
      theme.render,
    ),
  );

  const road = buildRoadGeometry();
  const roadMaterial = new THREE.MeshBasicMaterial({
    color: theme.render.road,
    side: THREE.DoubleSide,
  });
  installFlatElevationWarp(roadMaterial, elevationWarp);
  const roadMesh = new THREE.Mesh(road.road, roadMaterial);
  roadMesh.frustumCulled = false;
  scene.add(roadMesh);

  const leftEdgeMaterial = new THREE.MeshBasicMaterial({
    color: theme.render.neonLeft,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const rightEdgeMaterial = new THREE.MeshBasicMaterial({
    color: theme.render.neonRight,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  installFlatElevationWarp(leftEdgeMaterial, elevationWarp);
  installFlatElevationWarp(rightEdgeMaterial, elevationWarp);
  const leftEdgeMesh = new THREE.Mesh(road.leftEdge, leftEdgeMaterial);
  const rightEdgeMesh = new THREE.Mesh(road.rightEdge, rightEdgeMaterial);
  leftEdgeMesh.frustumCulled = false;
  rightEdgeMesh.frustumCulled = false;
  scene.add(leftEdgeMesh, rightEdgeMesh);

  const poles = buildPoles(elevationWarp, theme.render);
  scene.add(poles);
  const poleMaterial = poles.material as THREE.MeshBasicMaterial;

  const streaks = buildSpeedStreaks(theme.render);
  scene.add(streaks.mesh);

  const milestones = buildMilestones(elevationWarp, theme.render);
  scene.add(milestones.poles);
  for (const sign of milestones.signs) scene.add(sign.sprite);

  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(theme.render.skyTop) },
      horizonColor: { value: new THREE.Color(theme.render.skyHorizon) },
      groundColor: { value: new THREE.Color(theme.render.skyGround) },
    },
    vertexShader: `
      varying vec3 vPosition;
      void main() {
        vPosition = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPosition;
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      void main() {
        float h = normalize(vPosition).y;
        vec3 sky = mix(horizonColor, topColor, smoothstep(0.0, ${SKY.topRamp.toFixed(2)}, h));
        vec3 color = mix(groundColor, sky, smoothstep(${SKY.groundRampLow.toFixed(2)}, ${SKY.groundRampHigh.toFixed(2)}, h));
        float glow = exp(-pow(h / ${SKY.glowDivisor.toFixed(2)}, ${SKY.glowExponent.toFixed(1)})) * ${SKY.glowStrength.toFixed(2)} * step(0.0, h);
        color += horizonColor * glow * ${SKY.glowMultiplier.toFixed(2)};
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(
      SKY.radius,
      SKY.widthSegments,
      SKY.heightSegments,
    ),
    skyMaterial,
  );
  sky.frustumCulled = false;

  const stars = buildStars(theme.render);
  const backdrop = new THREE.Group();
  backdrop.add(sky, stars);
  scene.add(backdrop);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(1, 1),
    BLOOM.strength,
    BLOOM.radius,
    BLOOM.threshold,
  );
  composer.addPass(bloom);

  let targetSpeed = 0;
  let targetCadence = 0;
  let targetDistance = 0;
  let hasDistance = false;
  let displaySpeed = 0;
  let displayCadence = 0;
  let displayDistance = 0;
  let targetGrade = 0;
  let displayGrade = 0;
  let heartRate = 0;
  let maxHr = 0;
  let hasHeartRate = false;
  let heartPhase = 0;
  let rainbowPhase = RAINBOW.initialPhase;
  const rainbowLeft = new THREE.Color();
  const rainbowRight = new THREE.Color();
  let milestoneLoop = 0;

  function updateMilestoneLabels(loop: number): void {
    if (loop === milestoneLoop) return;
    milestoneLoop = loop;
    for (const sign of milestones.signs) {
      const label = formatMilestone(loop * TRACK_LENGTH + sign.baseZ);
      sign.material.map?.dispose();
      sign.material.map = makeSignTexture(
        label,
        sign.color,
        sign.big,
        theme.render,
      );
      sign.material.needsUpdate = true;
    }
  }

  let running = false;
  let raf = 0;
  let lastFrame = 0;
  let width = 0;
  let height = 0;
  let pixelRatio = 0;

  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = reduceQuery.matches;
  const onReduceChange = (event: MediaQueryListEvent): void => {
    reduced = event.matches;
  };
  reduceQuery.addEventListener('change', onReduceChange);

  function resize(): void {
    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    const nextRatio = Math.min(window.devicePixelRatio || 1, PIXEL_RATIO_CAP);
    if (nextWidth === width && nextHeight === height && nextRatio === pixelRatio) return;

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
    const motionScale = reduced ? REDUCED_MOTION_SCALE : 1;

    // Ease into speed changes and coast more gently when slowing down.
    const speedTau =
      targetSpeed > displaySpeed
        ? SMOOTHING.speedAccelTau
        : SMOOTHING.speedBrakeTau;
    displaySpeed += (targetSpeed - displaySpeed) * (1 - Math.exp(-dt / speedTau));
    const cadenceTau =
      targetCadence > displayCadence
        ? SMOOTHING.cadenceAccelTau
        : SMOOTHING.cadenceBrakeTau;
    displayCadence +=
      (targetCadence - displayCadence) * (1 - Math.exp(-dt / cadenceTau));

    // Advance the road from the smoothed speed so 1 Hz distance packets do not
    // make the camera pulse. Measured distance corrects drift once moving, and
    // large jumps (session reset / first packet) snap.
    const motionStep = (Math.max(0, displaySpeed) / 3.6) * motionScale * dt;
    if (hasDistance) {
      displayDistance += motionStep;
      const difference = targetDistance - displayDistance;
      if (Math.abs(difference) > SMOOTHING.distanceSnap) {
        displayDistance = targetDistance;
      } else if (difference > 0 && displaySpeed > SMOOTHING.catchupMinSpeed) {
        displayDistance +=
          difference * (1 - Math.exp(-dt / SMOOTHING.distanceCatchupTau));
      }
    } else {
      displayDistance += motionStep;
    }

    displayGrade +=
      (targetGrade - displayGrade) * (1 - Math.exp(-dt / SMOOTHING.gradeTau));

    const intensity = hasHeartRate ? heartRateIntensity(heartRate, maxHr) : 0;
    const beatSource = hasHeartRate ? heartRate : Math.max(0, displayCadence);
    heartPhase = (heartPhase + (Math.max(0, beatSource) / 60) * dt) % 1;
    const beat = 0.5 + 0.5 * Math.cos(heartPhase * Math.PI * 2);
    const amount = hasHeartRate
      ? HEART.beatIntensityBase + HEART.beatIntensityRange * intensity
      : HEART.noSignalBeatAmount;
    bloom.strength = BLOOM.strength * (1 - amount + amount * beat);

    if (!hasHeartRate) {
      // Tie the rainbow to pedal speed: one hue sweep every ~7 revolutions,
      // so it freezes when the rider stops and quickens with cadence.
      rainbowPhase =
        (rainbowPhase +
          (Math.max(0, displayCadence) / 60) *
            dt *
            RAINBOW.cyclesPerRev) %
        1;
      rainbowLeft.setHSL(
        rainbowPhase,
        RAINBOW.saturation,
        RAINBOW.lightness,
      );
      rainbowRight.setHSL(
        (rainbowPhase + RAINBOW.secondaryOffset) % 1,
        RAINBOW.saturation,
        RAINBOW.lightness,
      );
      leftEdgeMaterial.color.copy(rainbowLeft);
      rightEdgeMaterial.color.copy(rainbowRight);
      poleMaterial.color.copy(rainbowLeft).multiplyScalar(RAINBOW.poleScale);
      streaks.setColor(rainbowLeft);
      skyMaterial.uniforms.horizonColor.value
        .copy(rainbowLeft)
        .multiplyScalar(RAINBOW.skyTint);
    }

    updateMilestoneLabels(Math.floor(displayDistance / TRACK_LENGTH));

    const z = displayDistance % TRACK_LENGTH;
    elevationWarp.grade.value = displayGrade;
    elevationWarp.cameraZ.value = z;
    camera.position.set(pathX(z), CAMERA_HEIGHT, z);
    const ahead = z + LOOK_AHEAD;
    const lookLift =
      elevationLiftAt(ahead, z, displayGrade, TRACK_LENGTH) *
      GRADE_VIEW.cameraFollow;
    camera.lookAt(pathX(ahead), lookLift + CAMERA_LOOK_Y, ahead);
    for (const sign of milestones.signs) {
      sign.sprite.position.y =
        MILESTONES.spriteY +
        elevationLiftAt(sign.baseZ, z, displayGrade, TRACK_LENGTH);
      const distance = camera.position.distanceTo(sign.sprite.position);
      const fade =
        1 -
        smoothstep(
          MILESTONES.fadeNear,
          MILESTONES.fadeFar,
          distance,
        );
      sign.material.opacity = fade;
      sign.sprite.visible = fade > MILESTONES.visibilityThreshold;
    }
    backdrop.position.copy(camera.position);
    streaks.update(dt, z, displaySpeed, displayGrade);
  }

  function draw(): void {
    resize();
    if (width === 0 || height === 0) return;
    composer.render();
  }

  function frame(now: number): void {
    if (!running) return;
    const delta =
      lastFrame === 0 ? FALLBACK_FRAME_SECONDS : (now - lastFrame) / 1000;
    lastFrame = now;
    update(Math.min(MAX_DELTA_SECONDS, delta));
    draw();
    raf = requestAnimationFrame(frame);
  }

  return {
    setMotion(speedKmh, cadenceRpm, distanceM) {
      targetSpeed = Math.max(0, Number.isFinite(speedKmh) ? speedKmh : 0);
      targetCadence = Math.max(0, Number.isFinite(cadenceRpm) ? cadenceRpm : 0);
      if (distanceM !== undefined && Number.isFinite(distanceM)) {
        targetDistance = Math.max(0, distanceM);
        hasDistance = true;
      } else {
        hasDistance = false;
      }
    },
    setHeartRate(bpm, maxHeartRate) {
      if (bpm !== undefined && Number.isFinite(bpm) && maxHeartRate > 0) {
        hasHeartRate = true;
        heartRate = bpm;
        maxHr = maxHeartRate;
        const primary = heartRateColor(bpm, maxHeartRate);
        const secondary = heartRateColor(
          bpm + HEART.secondaryBpmOffset,
          maxHeartRate,
        );
        leftEdgeMaterial.color.set(primary);
        rightEdgeMaterial.color.set(secondary);
        poleMaterial.color.set(primary).multiplyScalar(RAINBOW.poleScale);
        streaks.setColor(primary);
        // Keep the sky tint well below the bloom threshold; the road and
        // poles carry the full zone colour.
        skyMaterial.uniforms.horizonColor.value
          .set(primary)
          .multiplyScalar(RAINBOW.skyTint);
      } else {
        // The render loop paints the cadence-driven rainbow while there is no
        // heart-rate signal.
        hasHeartRate = false;
      }
    },
    setGrade(grade) {
      const physical = Number.isFinite(grade)
        ? Math.min(GRADE_MAX, Math.max(GRADE_MIN, grade))
        : 0;
      targetGrade = physical * GRADE_VIEW.visualScale;
    },
    start() {
      if (running) return;
      running = true;
      lastFrame = 0;
      raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
    destroy() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      reduceQuery.removeEventListener('change', onReduceChange);
      renderer.dispose();
    },
  };
}
