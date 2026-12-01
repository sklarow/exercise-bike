/** Instanced neon shoulder poles. */
import * as THREE from 'three';

import { RIDE_RENDER_CONFIG } from '../../config/render.config';
import type { RenderThemeTokens } from '../../theme/config';
import {
  addRouteZAttribute,
  installInstancedElevationWarp,
  type ElevationWarp,
} from './elevation';
import { lateral, pathX } from './path';

const {
  trackLength: TRACK_LENGTH,
  roadHalfWidth: ROAD_HALF_WIDTH,
  extension: EXTENSION,
  poles: POLES,
} = RIDE_RENDER_CONFIG;

export interface PolesScene {
  mesh: THREE.InstancedMesh;
  material: THREE.MeshBasicMaterial;
}

export function createPoles(
  warp: ElevationWarp,
  theme: RenderThemeTokens,
): PolesScene {
  const geometry = new THREE.CylinderGeometry(
    POLES.radius,
    POLES.radius,
    POLES.height,
    POLES.radialSegments,
  );
  const material = new THREE.MeshBasicMaterial({
    color: theme.pole,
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
      const px =
        x + normal.x * (ROAD_HALF_WIDTH + POLES.shoulderOffset) * side;
      const pz =
        z + normal.z * (ROAD_HALF_WIDTH + POLES.shoulderOffset) * side;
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
  return { mesh, material };
}
