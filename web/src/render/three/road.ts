/** Neon road surface plus the two glowing edges. */
import * as THREE from 'three';

import { RIDE_RENDER_CONFIG } from '../../config/render.config';
import type { RenderThemeTokens } from '../../theme/config';
import {
  addRouteZAttribute,
  installFlatElevationWarp,
  type ElevationWarp,
} from './elevation';
import { lateral, pathX } from './path';

const {
  trackLength: TRACK_LENGTH,
  roadHalfWidth: ROAD_HALF_WIDTH,
  geometryStep: GEOMETRY_STEP,
  extension: EXTENSION,
  edgeWidth: EDGE_WIDTH,
  edgeElevation: EDGE_ELEVATION,
} = RIDE_RENDER_CONFIG;

export interface RoadScene {
  group: THREE.Group;
  leftEdgeMaterial: THREE.MeshBasicMaterial;
  rightEdgeMaterial: THREE.MeshBasicMaterial;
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
      lx + normal.x * EDGE_WIDTH,
      EDGE_ELEVATION,
      lz + normal.z * EDGE_WIDTH,
    );
    leftEdgeRouteZ.push(z, z);
    rightEdge.push(
      rx,
      EDGE_ELEVATION,
      rz,
      rx - normal.x * EDGE_WIDTH,
      EDGE_ELEVATION,
      rz - normal.z * EDGE_WIDTH,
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
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(positions, 3),
    );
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

export function createRoad(
  warp: ElevationWarp,
  theme: RenderThemeTokens,
): RoadScene {
  const geometry = buildRoadGeometry();

  const roadMaterial = new THREE.MeshBasicMaterial({
    color: theme.road,
    side: THREE.DoubleSide,
  });
  installFlatElevationWarp(roadMaterial, warp);
  const roadMesh = new THREE.Mesh(geometry.road, roadMaterial);
  roadMesh.frustumCulled = false;

  const leftEdgeMaterial = new THREE.MeshBasicMaterial({
    color: theme.neonLeft,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const rightEdgeMaterial = new THREE.MeshBasicMaterial({
    color: theme.neonRight,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  installFlatElevationWarp(leftEdgeMaterial, warp);
  installFlatElevationWarp(rightEdgeMaterial, warp);

  const leftEdgeMesh = new THREE.Mesh(geometry.leftEdge, leftEdgeMaterial);
  const rightEdgeMesh = new THREE.Mesh(geometry.rightEdge, rightEdgeMaterial);
  leftEdgeMesh.frustumCulled = false;
  rightEdgeMesh.frustumCulled = false;

  const group = new THREE.Group();
  group.add(roadMesh, leftEdgeMesh, rightEdgeMesh);
  return { group, leftEdgeMaterial, rightEdgeMaterial };
}
