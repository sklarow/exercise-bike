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
} from '../../src/grade';
import { heartRateIntensity, heartRateZoneColor } from '../../src/hr-zones';
import {
  addRouteZAttribute,
  createElevationWarp,
  installFlatElevationWarp,
  installInstancedElevationWarp,
  type ElevationWarp,
} from './elevation-warp';
import { createGround3D } from './ground3d';
import type { RideSceneHandle } from './ride-scene';

const TRACK_LENGTH = 30000; // metres per loop
const ROAD_HALF_WIDTH = 4;
const CAMERA_HEIGHT = 1.45;
const LOOK_AHEAD = 35;
const GEOMETRY_STEP = 10;
const EXTENSION = 260;
/** Poles are decorative: tighter spacing raises the perceived speed without
 *  changing the distance mapping. 19 m ≈ passing cues 30% more often than 25 m. */
const POLE_INTERVAL = 19;
const MILESTONE_INTERVAL = 500;
/** Hide far milestone boards so they do not appear as dark horizon specks. */
const MILESTONE_FADE_NEAR = 90;
const MILESTONE_FADE_FAR = 260;
const SPEED_ACCEL_TAU = 0.3;
const SPEED_BRAKE_TAU = 0.6;
const CADENCE_ACCEL_TAU = 0.35;
const CADENCE_BRAKE_TAU = 0.7;
const DISTANCE_CATCHUP_TAU = 1.5;
const GRADE_TAU = 1.2;
/** Arcade exaggeration of the physical resistance grade. */
const GRADE_VISUAL_SCALE = 2.5;
/** The camera follows only part of the slope so hills read as hills. */
const CAMERA_GRADE_FOLLOW = 0.55;
/** Rainbow cycles per pedal revolution when no heart-rate strap is present. */
const RAINBOW_CYCLES_PER_REV = 0.14;

function pathX(z: number): number {
  return 50 * Math.sin((z / 1000) * Math.PI * 2) + 18 * Math.sin((z / 500) * Math.PI * 2);
}

function pathTangentX(z: number): number {
  return (
    50 * ((Math.PI * 2) / 1000) * Math.cos((z / 1000) * Math.PI * 2) +
    18 * ((Math.PI * 2) / 500) * Math.cos((z / 500) * Math.PI * 2)
  );
}

/** Horizontal unit normal, pointing to the road's left. */
function lateral(z: number): { x: number; z: number } {
  const dx = pathTangentX(z);
  const length = Math.hypot(1, dx) || 1;
  return { x: 1 / length, z: -dx / length };
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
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
  const edgeWidth = 0.14;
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
      0.02,
      lz,
      lx + normal.x * edgeWidth,
      0.02,
      lz + normal.z * edgeWidth,
    );
    leftEdgeRouteZ.push(z, z);
    rightEdge.push(
      rx,
      0.02,
      rz,
      rx - normal.x * edgeWidth,
      0.02,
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

function buildPoles(warp: ElevationWarp): THREE.InstancedMesh {
  const geometry = new THREE.CylinderGeometry(0.06, 0.06, 2.6, 5);
  const material = new THREE.MeshBasicMaterial({ color: 0x2a9ec0, toneMapped: false });
  const slots = (Math.floor((TRACK_LENGTH + EXTENSION) / POLE_INTERVAL) + 1) * 2;
  const mesh = new THREE.InstancedMesh(geometry, material, slots);
  const matrix = new THREE.Matrix4();
  const routeZ: number[] = [];
  let index = 0;

  for (let z = 0; z <= TRACK_LENGTH + EXTENSION; z += POLE_INTERVAL) {
    const x = pathX(z);
    const normal = lateral(z);
    for (const side of [-1, 1]) {
      const px = x + normal.x * (ROAD_HALF_WIDTH + 0.45) * side;
      const pz = z + normal.z * (ROAD_HALF_WIDTH + 0.45) * side;
      matrix.makeTranslation(px, 1.3, pz);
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

function makeSignTexture(label: string, color: string, big: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available for the sign.');

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(4, 8, 16, 0.88)';
  ctx.strokeStyle = color;
  ctx.lineWidth = big ? 5 : 3;
  ctx.beginPath();
  ctx.roundRect(3, 3, canvas.width - 6, canvas.height - 6, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.font = `600 ${big ? 36 : 30}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 1);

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

function buildMilestones(warp: ElevationWarp): {
  signs: MilestoneSign[];
  poles: THREE.InstancedMesh;
} {
  const signs: MilestoneSign[] = [];
  const geometry = new THREE.CylinderGeometry(0.1, 0.1, 4.6, 6);
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const count = Math.floor(TRACK_LENGTH / MILESTONE_INTERVAL) * 2 + 2;
  const poles = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  const routeZ: number[] = [];
  let index = 0;

  for (let z = MILESTONE_INTERVAL; z < TRACK_LENGTH; z += MILESTONE_INTERVAL) {
    const x = pathX(z);
    const normal = lateral(z);
    const rank = z % 10000 === 0 ? 3 : z % 1000 === 0 ? 2 : 1;
    const signColor = rank === 3 ? '#e8c76a' : rank === 2 ? '#cfe7f5' : '#9fdcff';

    for (const side of [-1, 1]) {
      const px = x + normal.x * (ROAD_HALF_WIDTH + 0.55) * side;
      const pz = z + normal.z * (ROAD_HALF_WIDTH + 0.55) * side;
      matrix.makeTranslation(px, 2.3, pz);
      poles.setMatrixAt(index, matrix);
      color.set(signColor);
      poles.setColorAt(index, color);
      routeZ.push(z);
      index += 1;
    }

    const material = new THREE.SpriteMaterial({
      map: makeSignTexture(formatMilestone(z), signColor, rank === 3),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    });
    const sprite = new THREE.Sprite(material);
    const scale = rank === 3 ? 11 : rank === 2 ? 9 : 7;
    sprite.scale.set(scale, scale * 0.375, 1);
    // Hang the sign over the road centre so it reads between the two marker
    // poles instead of floating off the left shoulder.
    sprite.position.set(x, 7, z);
    sprite.visible = false;
    sprite.renderOrder = 10;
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

function buildStars(): THREE.Points {
  const count = 700;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 500;
    positions[i * 3 + 1] = 10 + Math.random() * 180;
    positions[i * 3 + 2] = (Math.random() - 0.3) * 500;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xbfdfff,
    size: 0.9,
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
function buildSpeedStreaks(): {
  mesh: THREE.LineSegments;
  update: (
    dt: number,
    cameraZ: number,
    speedKmh: number,
    grade: number,
  ) => void;
  setColor: (color: THREE.ColorRepresentation) => void;
} {
  const COUNT = 80;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(COUNT * 2 * 3);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const material = new THREE.LineBasicMaterial({
    color: 0x3fdcff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const mesh = new THREE.LineSegments(geometry, material);
  mesh.frustumCulled = false;

  const streaks: Streak[] = Array.from({ length: COUNT }, () => ({
    ahead: Math.random() * 170,
    offset: (Math.random() < 0.5 ? -1 : 1) * (ROAD_HALF_WIDTH + 1 + Math.random() * 6),
    height: 0.2 + Math.random() * 3,
    length: 2 + Math.random() * 5,
  }));

  function update(
    dt: number,
    cameraZ: number,
    speedKmh: number,
    grade: number,
  ): void {
    const speedMs = Math.max(0, speedKmh) / 3.6;
    const closing = speedMs * 1.8;
    material.opacity = Math.min(0.45, (speedMs / 12) * 0.45);

    const attribute = geometry.getAttribute('position') as THREE.BufferAttribute;
    const array = attribute.array as Float32Array;

    for (let i = 0; i < COUNT; i += 1) {
      const streak = streaks[i];
      streak.ahead -= closing * dt;
      if (streak.ahead < -5) {
        streak.ahead = 130 + Math.random() * 50;
        streak.offset =
          (Math.random() < 0.5 ? -1 : 1) * (ROAD_HALF_WIDTH + 1 + Math.random() * 6);
        streak.height = 0.2 + Math.random() * 3;
        streak.length = 2 + Math.random() * 5;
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
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x03040a);
  scene.fog = new THREE.FogExp2(0x03040a, 0.007);

  const camera = new THREE.PerspectiveCamera(76, 1, 0.1, 600);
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
    ),
  );

  const road = buildRoadGeometry();
  const roadMaterial = new THREE.MeshBasicMaterial({
    color: 0x141d33,
    side: THREE.DoubleSide,
  });
  installFlatElevationWarp(roadMaterial, elevationWarp);
  const roadMesh = new THREE.Mesh(road.road, roadMaterial);
  roadMesh.frustumCulled = false;
  scene.add(roadMesh);

  const leftEdgeMaterial = new THREE.MeshBasicMaterial({
    color: 0x3fdcff,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const rightEdgeMaterial = new THREE.MeshBasicMaterial({
    color: 0xff4fd8,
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

  const poles = buildPoles(elevationWarp);
  scene.add(poles);
  const poleMaterial = poles.material as THREE.MeshBasicMaterial;

  const streaks = buildSpeedStreaks();
  scene.add(streaks.mesh);

  const milestones = buildMilestones(elevationWarp);
  scene.add(milestones.poles);
  for (const sign of milestones.signs) scene.add(sign.sprite);

  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x02030a) },
      horizonColor: { value: new THREE.Color(0x1b3a6b) },
      groundColor: { value: new THREE.Color(0x03050a) },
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
        vec3 sky = mix(horizonColor, topColor, smoothstep(0.0, 0.28, h));
        vec3 color = mix(groundColor, sky, smoothstep(-0.04, 0.02, h));
        float glow = exp(-pow(h / 0.05, 2.0)) * 0.16 * step(0.0, h);
        color += horizonColor * glow * 0.5;
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), skyMaterial);
  sky.frustumCulled = false;

  const stars = buildStars();
  const backdrop = new THREE.Group();
  backdrop.add(sky, stars);
  scene.add(backdrop);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.4, 0.25);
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
  let rainbowPhase = 0.52;
  const rainbowLeft = new THREE.Color();
  const rainbowRight = new THREE.Color();
  let milestoneLoop = 0;

  function updateMilestoneLabels(loop: number): void {
    if (loop === milestoneLoop) return;
    milestoneLoop = loop;
    for (const sign of milestones.signs) {
      const label = formatMilestone(loop * TRACK_LENGTH + sign.baseZ);
      sign.material.map?.dispose();
      sign.material.map = makeSignTexture(label, sign.color, sign.big);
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
    const nextRatio = Math.min(window.devicePixelRatio || 1, 1.75);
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
    const motionScale = reduced ? 0.15 : 1;

    // Ease into speed changes and coast more gently when slowing down.
    const speedTau = targetSpeed > displaySpeed ? SPEED_ACCEL_TAU : SPEED_BRAKE_TAU;
    displaySpeed += (targetSpeed - displaySpeed) * (1 - Math.exp(-dt / speedTau));
    const cadenceTau =
      targetCadence > displayCadence ? CADENCE_ACCEL_TAU : CADENCE_BRAKE_TAU;
    displayCadence +=
      (targetCadence - displayCadence) * (1 - Math.exp(-dt / cadenceTau));

    // Advance the road from the smoothed speed so 1 Hz distance packets do not
    // make the camera pulse. Measured distance corrects drift once moving, and
    // large jumps (session reset / first packet) snap.
    const motionStep = (Math.max(0, displaySpeed) / 3.6) * motionScale * dt;
    if (hasDistance) {
      displayDistance += motionStep;
      const difference = targetDistance - displayDistance;
      if (Math.abs(difference) > 30) displayDistance = targetDistance;
      else if (difference > 0 && displaySpeed > 0.5) {
        displayDistance += difference * (1 - Math.exp(-dt / DISTANCE_CATCHUP_TAU));
      }
    } else {
      displayDistance += motionStep;
    }

    displayGrade +=
      (targetGrade - displayGrade) * (1 - Math.exp(-dt / GRADE_TAU));

    const intensity = hasHeartRate ? heartRateIntensity(heartRate, maxHr) : 0;
    const beatSource = hasHeartRate ? heartRate : Math.max(0, displayCadence);
    heartPhase = (heartPhase + (Math.max(0, beatSource) / 60) * dt) % 1;
    const beat = 0.5 + 0.5 * Math.cos(heartPhase * Math.PI * 2);
    const amount = hasHeartRate ? 0.06 + 0.14 * intensity : 0.03;
    bloom.strength = 0.7 * (1 - amount + amount * beat);

    if (!hasHeartRate) {
      // Tie the rainbow to pedal speed: one hue sweep every ~7 revolutions,
      // so it freezes when the rider stops and quickens with cadence.
      rainbowPhase =
        (rainbowPhase + (Math.max(0, displayCadence) / 60) * dt * RAINBOW_CYCLES_PER_REV) % 1;
      rainbowLeft.setHSL(rainbowPhase, 1, 0.55);
      rainbowRight.setHSL((rainbowPhase + 0.12) % 1, 1, 0.55);
      leftEdgeMaterial.color.copy(rainbowLeft);
      rightEdgeMaterial.color.copy(rainbowRight);
      poleMaterial.color.copy(rainbowLeft).multiplyScalar(0.65);
      streaks.setColor(rainbowLeft);
      skyMaterial.uniforms.horizonColor.value.copy(rainbowLeft).multiplyScalar(0.12);
    }

    updateMilestoneLabels(Math.floor(displayDistance / TRACK_LENGTH));

    const z = displayDistance % TRACK_LENGTH;
    elevationWarp.grade.value = displayGrade;
    elevationWarp.cameraZ.value = z;
    camera.position.set(pathX(z), CAMERA_HEIGHT, z);
    const ahead = z + LOOK_AHEAD;
    const lookLift =
      elevationLiftAt(ahead, z, displayGrade, TRACK_LENGTH) *
      CAMERA_GRADE_FOLLOW;
    camera.lookAt(pathX(ahead), lookLift + 0.6, ahead);
    for (const sign of milestones.signs) {
      sign.sprite.position.y =
        7 + elevationLiftAt(sign.baseZ, z, displayGrade, TRACK_LENGTH);
      const distance = camera.position.distanceTo(sign.sprite.position);
      const fade =
        1 - smoothstep(MILESTONE_FADE_NEAR, MILESTONE_FADE_FAR, distance);
      sign.material.opacity = fade;
      sign.sprite.visible = fade > 0.015;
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
    const delta = lastFrame === 0 ? 1 / 60 : (now - lastFrame) / 1000;
    lastFrame = now;
    update(Math.min(0.05, delta));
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
        const primary = heartRateZoneColor(bpm, maxHeartRate);
        const secondary = heartRateZoneColor(bpm + 12, maxHeartRate);
        leftEdgeMaterial.color.set(primary);
        rightEdgeMaterial.color.set(secondary);
        poleMaterial.color.set(primary).multiplyScalar(0.65);
        streaks.setColor(primary);
        // Keep the sky tint well below the bloom threshold; the road and
        // poles carry the full zone colour.
        skyMaterial.uniforms.horizonColor.value.set(primary).multiplyScalar(0.12);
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
      targetGrade = physical * GRADE_VISUAL_SCALE;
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
