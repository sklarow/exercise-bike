import * as THREE from 'three';

import { smoothstep } from '../../../../src/format/numeric';
import { GROUND_RENDER_CONFIG } from '../../config/render.config';
import type { RenderThemeTokens } from '../../theme/config';
import {
  addRouteZAttribute,
  bindElevationUniforms,
  ELEVATION_ROUTE_ATTRIBUTE,
  elevationBeginVertexSnippet,
  elevationShaderPrelude,
  installInstancedElevationWarp,
  type ElevationWarp,
} from './elevation';

/**
 * Procedural cyberpunk ground for the ride scene.
 *
 * The terrain is a static low-poly shoulder mesh built along the road for the
 * whole loop. Its vertical position is driven at render time by the shared
 * resistance elevation warp. A grid is drawn in the terrain shader (so it
 * wraps over every facet), and sparse wireframe monoliths sit on the outer
 * slopes. Everything is unlit and fogged, matching the neon road.
 */

export interface GroundPath {
  halfWidth: number;
  trackLength: number;
  endZ: number;
  pathX(z: number): number;
  lateral(z: number): { x: number; z: number };
}

interface GroundVertex {
  x: number;
  y: number;
  z: number;
  routeZ: number;
  u: number;
  v: number;
  offset: number;
}

const {
  alongStep: ALONG_STEP,
  // Lateral offsets from the centreline; the first sits under the road for a
  // clean shoulder, then the bands widen towards the fog.
  lateralOffsets: LATERAL_OFFSETS,
  gridSpacing: GRID_SPACING,
  majorGrid: MAJOR_GRID,
  objectCount: OBJECT_COUNT,
  colorSeed: COLOR_SEED,
  objectSeed: OBJECT_SEED,
  grid: GRID,
  objects: OBJECTS,
} = GROUND_RENDER_CONFIG;

function hash2(x: number, y: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

function noise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function periodicZ(z: number, trackLength: number): number {
  return ((z % trackLength) + trackLength) % trackLength;
}

/** Height offset from the road surface at this lateral distance. */
function terrainOffset(
  z: number,
  distance: number,
  side: number,
  halfWidth: number,
  trackLength: number,
): number {
  const zz = periodicZ(z, trackLength);
  const sideSeed = side > 0 ? 17.3 : -7.9;
  const fromRoad = Math.max(0, distance - halfWidth);
  const near = smoothstep(0, 7, fromRoad);
  const mid = smoothstep(7, 55, fromRoad);
  const far = smoothstep(55, 220, fromRoad);

  const n1 = noise2(zz / 170 + sideSeed, distance / 85);
  const n2 = noise2(zz / 47 - sideSeed, distance / 25 + 3.1);
  const n3 = noise2(zz / 520 + sideSeed * 2.3, distance / 190 + 8.7);
  const n4 = noise2(zz / 90 + 1.7, distance / 45 - sideSeed);

  let offset = -0.2;
  offset += near * (n2 - 0.5) * 1.1;
  offset += mid * ((n1 - 0.5) * 18 + (n4 - 0.5) * 4);
  offset += far * ((n3 - 0.45) * 46 + (n1 - 0.5) * 14);
  offset -= mid * Math.max(0, 0.38 - n2) * 16;
  const nearRidge =
    smoothstep(6, 22, fromRoad) * (1 - smoothstep(30, 100, fromRoad));
  offset += nearRidge * (n2 - 0.45) * 7;

  // Flatten distant layers into rough terraces, blended so the low-poly
  // ground still rolls naturally.
  const terraced = Math.round(offset / 4) * 4;
  offset += (terraced - offset) * far * 0.55;

  return Math.min(30, Math.max(-22, offset));
}

function terrainHeight(
  path: GroundPath,
  z: number,
  distance: number,
  side: number,
): number {
  return terrainOffset(z, distance, side, path.halfWidth, path.trackLength);
}

function makeTerrain(
  path: GroundPath,
  warp: ElevationWarp,
  render: RenderThemeTokens,
): THREE.Mesh {
  const rowCount = Math.ceil(path.endZ / ALONG_STEP) + 1;
  const rowsBySide: GroundVertex[][][] = [];

  for (const side of [-1, 1]) {
    const rows: GroundVertex[][] = [];
    for (let row = 0; row < rowCount; row += 1) {
      const z = Math.min(path.endZ, row * ALONG_STEP);
      const centerX = path.pathX(z);
      const normal = path.lateral(z);
      const columns: GroundVertex[] = LATERAL_OFFSETS.map((offset) => {
        const distance = path.halfWidth + offset;
        const heightOffset = terrainOffset(
          z,
          distance,
          side,
          path.halfWidth,
          path.trackLength,
        );
        return {
          x: centerX + normal.x * distance * side,
          y: heightOffset,
          z: z + normal.z * distance * side,
          routeZ: z,
          u: z / GRID_SPACING,
          v: (distance * side) / GRID_SPACING,
          offset: heightOffset,
        };
      });
      rows.push(columns);
    }
    rowsBySide.push(rows);
  }

  const positions: number[] = [];
  const colors: number[] = [];
  const gridUvs: number[] = [];
  const routeZs: number[] = [];
  const random = mulberry32(COLOR_SEED);
  const color = new THREE.Color();

  const pushTriangle = (
    a: GroundVertex,
    b: GroundVertex,
    c: GroundVertex,
  ): void => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    gridUvs.push(a.u, a.v, b.u, b.v, c.u, c.v);
    routeZs.push(a.routeZ, b.routeZ, c.routeZ);

    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const acx = c.x - a.x;
    const acy = c.y - a.y;
    const acz = c.z - a.z;
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const normalLength = Math.hypot(nx, ny, nz) || 1;
    const light = Math.max(
      0,
      (nx * 0.35 + ny * 0.82 + nz * 0.2) / normalLength,
    );
    const shade = 0.52 + light * 0.82;

    const height = (a.offset + b.offset + c.offset) / 3;
    const hue = Math.min(0.74, 0.55 + random() * 0.17 + Math.max(0, height) * 0.0015);
    const lightness =
      (0.038 + random() * 0.034 + Math.min(0.022, Math.max(0, height) * 0.0009)) *
      shade;
    color.setHSL(hue, 0.5, lightness);
    const [r, g, blue] = color.toArray();
    colors.push(r, g, blue, r, g, blue, r, g, blue);
  };

  for (const rows of rowsBySide) {
    for (let row = 0; row < rows.length - 1; row += 1) {
      for (let column = 0; column < LATERAL_OFFSETS.length - 1; column += 1) {
        const a = rows[row][column];
        const b = rows[row][column + 1];
        const c = rows[row + 1][column];
        const d = rows[row + 1][column + 1];
        pushTriangle(a, b, c);
        pushTriangle(b, d, c);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute(
    ELEVATION_ROUTE_ATTRIBUTE,
    new THREE.Float32BufferAttribute(routeZs, 1),
  );
  geometry.setAttribute('gridUv', new THREE.Float32BufferAttribute(gridUvs, 2));
  geometry.computeBoundingSphere();

  const material = new THREE.MeshBasicMaterial({
    color: render.base,
    vertexColors: true,
    side: THREE.DoubleSide,
    fog: true,
    toneMapped: false,
  });

  material.onBeforeCompile = (shader) => {
    const fineColor = new THREE.Color(render.groundFine);
    const majorColor = new THREE.Color(render.groundMajor);
    shader.uniforms.groundFineColor = { value: fineColor };
    shader.uniforms.groundMajorColor = { value: majorColor };
    bindElevationUniforms(shader, warp);

    shader.vertexShader = `${elevationShaderPrelude()}
attribute vec2 gridUv;
varying vec2 vGroundGridUv;
varying float vGroundDistance;
${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
${elevationBeginVertexSnippet()}
vGroundGridUv = gridUv;
vec4 groundViewPosition = modelViewMatrix * vec4(transformed, 1.0);
vGroundDistance = -groundViewPosition.z;`,
    );

    shader.fragmentShader = `uniform vec3 groundFineColor;
uniform vec3 groundMajorColor;
varying vec2 vGroundGridUv;
varying float vGroundDistance;
${shader.fragmentShader}`.replace(
      '#include <tonemapping_fragment>',
      `float groundGridFade = 1.0 - smoothstep(${GRID.fadeNear.toFixed(1)}, ${GRID.fadeFar.toFixed(1)}, vGroundDistance);
vec2 fineCell = abs(fract(vGroundGridUv - 0.5) - 0.5) / fwidth(vGroundGridUv);
float fineLine = 1.0 - smoothstep(0.0, ${GRID.fineLineWidth.toFixed(1)}, min(fineCell.x, fineCell.y));
vec2 majorUv = vGroundGridUv / ${MAJOR_GRID.toFixed(1)};
vec2 majorCell = abs(fract(majorUv - 0.5) - 0.5) / fwidth(majorUv);
float majorLine = 1.0 - smoothstep(0.0, ${GRID.majorLineWidth.toFixed(1)}, min(majorCell.x, majorCell.y));
gl_FragColor.rgb += (groundFineColor * fineLine * ${GRID.fineOpacity.toFixed(2)} + groundMajorColor * majorLine * ${GRID.majorOpacity.toFixed(2)}) * groundGridFade;
#include <tonemapping_fragment>`,
    );
  };
  material.customProgramCacheKey = () => GRID.cacheKey;

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

function makeObjects(
  path: GroundPath,
  warp: ElevationWarp,
  render: RenderThemeTokens,
): THREE.Group {
  const group = new THREE.Group();
  const random = mulberry32(OBJECT_SEED);
  const pyramidMatrices: THREE.Matrix4[] = [];
  const obeliskMatrices: THREE.Matrix4[] = [];
  const pyramidRouteZ: number[] = [];
  const obeliskRouteZ: number[] = [];
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const euler = new THREE.Euler();

  for (let index = 0; index < OBJECT_COUNT; index += 1) {
    const z =
      ((index + OBJECTS.zStartOffset + random() * OBJECTS.zJitter) /
        OBJECT_COUNT) *
      path.trackLength;
    const side = index % 2 === 0 ? -1 : 1;
    const near = random() < OBJECTS.nearChance;
    const distance =
      path.halfWidth +
      (near
        ? OBJECTS.nearDistanceMin + random() * OBJECTS.nearDistanceSpread
        : OBJECTS.farDistanceMin + random() * OBJECTS.farDistanceSpread);
    const normal = path.lateral(z);
    const height = OBJECTS.heightMin + random() * OBJECTS.heightSpread;
    const width = OBJECTS.widthMin + random() * OBJECTS.widthSpread;
    const base = terrainHeight(path, z, distance, side);
    const tilt = (random() - 0.5) * OBJECTS.tiltRange;
    const yaw = random() * OBJECTS.yawRange;

    position.set(
      path.pathX(z) + normal.x * distance * side,
      base + height / 2 + OBJECTS.baseYOffset,
      z + normal.z * distance * side,
    );
    euler.set(tilt, yaw, (random() - 0.5) * OBJECTS.tiltRange);
    quaternion.setFromEuler(euler);
    scale.set(width, height, width);
    matrix.compose(position, quaternion, scale);

    if (index % 2 === 0) {
      pyramidMatrices.push(matrix.clone());
      pyramidRouteZ.push(z);
    } else {
      obeliskMatrices.push(matrix.clone());
      obeliskRouteZ.push(z);
    }
  }

  const pyramidGeometry = new THREE.ConeGeometry(1, 1, 4, 1, false);
  const obeliskGeometry = new THREE.BoxGeometry(1, 1, 1);
  addRouteZAttribute(pyramidGeometry, pyramidRouteZ, true);
  addRouteZAttribute(obeliskGeometry, obeliskRouteZ, true);
  const pyramidMaterial = new THREE.MeshBasicMaterial({
    color: render.monolithA,
    wireframe: true,
    transparent: true,
    opacity: OBJECTS.pyramidOpacity,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
  const obeliskMaterial = new THREE.MeshBasicMaterial({
    color: render.monolithB,
    wireframe: true,
    transparent: true,
    opacity: OBJECTS.obeliskOpacity,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
  installInstancedElevationWarp(pyramidMaterial, warp);
  installInstancedElevationWarp(obeliskMaterial, warp);

  const pyramids = new THREE.InstancedMesh(
    pyramidGeometry,
    pyramidMaterial,
    pyramidMatrices.length,
  );
  const obelisks = new THREE.InstancedMesh(
    obeliskGeometry,
    obeliskMaterial,
    obeliskMatrices.length,
  );

  pyramidMatrices.forEach((instance, index) => pyramids.setMatrixAt(index, instance));
  obeliskMatrices.forEach((instance, index) => obelisks.setMatrixAt(index, instance));
  pyramids.instanceMatrix.needsUpdate = true;
  obelisks.instanceMatrix.needsUpdate = true;
  pyramids.frustumCulled = false;
  obelisks.frustumCulled = false;
  group.add(pyramids, obelisks);
  return group;
}

export function createGround3D(
  path: GroundPath,
  warp: ElevationWarp,
  render: RenderThemeTokens,
): THREE.Group {
  const group = new THREE.Group();
  group.add(
    makeTerrain(path, warp, render),
    makeObjects(path, warp, render),
  );
  return group;
}
