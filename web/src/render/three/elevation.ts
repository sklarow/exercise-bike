/**
 * Camera-relative elevation warp for the ride scene.
 *
 * The warp is a GPU-only vertex displacement. It pivots at the camera, so the
 * rider stays at road height while the route climbs or descends ahead. Every
 * material that receives the warp must use a geometry with a route-z attribute.
 */
import * as THREE from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';

import {
  ELEVATION_FADE_END,
  ELEVATION_FADE_START,
} from '../../../../src/domain/elevation/grade';

export interface ElevationWarp {
  grade: { value: number };
  cameraZ: { value: number };
  trackLength: { value: number };
}

export const ELEVATION_ROUTE_ATTRIBUTE = 'aElevationRouteZ';

export function createElevationWarp(trackLength: number): ElevationWarp {
  return {
    grade: { value: 0 },
    cameraZ: { value: 0 },
    trackLength: { value: trackLength },
  };
}

/** Attach one route-z value per vertex, or per instance for instanced meshes. */
export function addRouteZAttribute(
  geometry: THREE.BufferGeometry,
  routeZ: ArrayLike<number>,
  instanced = false,
): void {
  const data = routeZ instanceof Float32Array ? routeZ : new Float32Array(routeZ);
  geometry.setAttribute(
    ELEVATION_ROUTE_ATTRIBUTE,
    instanced
      ? new THREE.InstancedBufferAttribute(data, 1)
      : new THREE.Float32BufferAttribute(data, 1),
  );
}

export function bindElevationUniforms(
  shader: WebGLProgramParametersWithUniforms,
  warp: ElevationWarp,
): void {
  shader.uniforms.uElevationGrade = warp.grade;
  shader.uniforms.uElevationCameraZ = warp.cameraZ;
  shader.uniforms.uElevationTrackLength = warp.trackLength;
}

/** GLSL prologue shared by flat and instanced geometry. */
export function elevationShaderPrelude(): string {
  const fadeStart = ELEVATION_FADE_START.toFixed(1);
  const fadeEnd = ELEVATION_FADE_END.toFixed(1);
  return `attribute float ${ELEVATION_ROUTE_ATTRIBUTE};
uniform float uElevationGrade;
uniform float uElevationCameraZ;
uniform float uElevationTrackLength;

float elevationLift(float routeZ) {
  float halfLength = uElevationTrackLength * 0.5;
  float delta = mod(routeZ - uElevationCameraZ + halfLength, uElevationTrackLength) - halfLength;
  float fade = 1.0 - smoothstep(${fadeStart}, ${fadeEnd}, abs(delta));
  return uElevationGrade * delta * fade;
}
`;
}

export function elevationBeginVertexSnippet(): string {
  return `transformed.y += elevationLift(${ELEVATION_ROUTE_ATTRIBUTE});`;
}

/**
 * Flat, non-instanced objects can lift their local y before the normal
 * projection. Their transforms are identity in this scene.
 */
export function installFlatElevationWarp(
  material: THREE.Material,
  warp: ElevationWarp,
  cacheKey = 'elevation-warp-flat-v1',
): void {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    bindElevationUniforms(shader, warp);
    shader.vertexShader = `${elevationShaderPrelude()}\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n${elevationBeginVertexSnippet()}`,
    );
  };
  material.customProgramCacheKey = () => cacheKey;
  material.needsUpdate = true;
}

/**
 * Instanced objects must lift in world space after their instance and model
 * transforms so rotated or scaled meshes stay rigid.
 */
export function installInstancedElevationWarp(
  material: THREE.Material,
  warp: ElevationWarp,
  cacheKey = 'elevation-warp-instanced-v1',
): void {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    bindElevationUniforms(shader, warp);
    shader.vertexShader = `${elevationShaderPrelude()}\n${shader.vertexShader}`.replace(
      '#include <project_vertex>',
      `vec4 mvPosition = vec4(transformed, 1.0);

#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif

#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif

mvPosition = modelMatrix * mvPosition;
mvPosition.y += elevationLift(${ELEVATION_ROUTE_ATTRIBUTE});
mvPosition = viewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  material.customProgramCacheKey = () => cacheKey;
  material.needsUpdate = true;
}
