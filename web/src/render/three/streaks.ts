/**
 * Decorative roadside speed streaks. They close faster than the road surface,
 * which raises perceived speed without disturbing the distance mapping.
 */
import * as THREE from 'three';

import { elevationLiftAt } from '../../../../src/domain/elevation/grade';
import { RIDE_RENDER_CONFIG } from '../../config/render.config';
import type { RenderThemeTokens } from '../../theme/config';
import { lateral, pathX } from './path';

const {
  trackLength: TRACK_LENGTH,
  roadHalfWidth: ROAD_HALF_WIDTH,
  streaks: STREAKS,
} = RIDE_RENDER_CONFIG;

interface Streak {
  ahead: number;
  offset: number;
  height: number;
  length: number;
}

export interface SpeedStreaks {
  mesh: THREE.LineSegments;
  update(
    dt: number,
    cameraZ: number,
    speedKmh: number,
    grade: number,
  ): void;
  setColor(color: THREE.ColorRepresentation): void;
}

export function createSpeedStreaks(
  theme: RenderThemeTokens,
): SpeedStreaks {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(STREAKS.count * 2 * 3);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const material = new THREE.LineBasicMaterial({
    color: theme.streak,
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

    const attribute = geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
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
