/** Distance milestone signs and their marker poles. */
import * as THREE from 'three';

import { elevationLiftAt } from '../../../../src/domain/elevation/grade';
import { smoothstep } from '../../../../src/format/numeric';
import { RIDE_RENDER_CONFIG } from '../../config/render.config';
import type { RenderThemeTokens } from '../../theme/config';
import {
  addRouteZAttribute,
  installInstancedElevationWarp,
  type ElevationWarp,
} from './elevation';
import { formatMilestone, lateral, pathX } from './path';

const {
  trackLength: TRACK_LENGTH,
  roadHalfWidth: ROAD_HALF_WIDTH,
  milestones: MILESTONES,
} = RIDE_RENDER_CONFIG;

interface MilestoneSign {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  baseZ: number;
  color: string;
  big: boolean;
}

function makeSignTexture(
  label: string,
  color: string,
  big: boolean,
  theme: RenderThemeTokens,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = MILESTONES.textureWidth;
  canvas.height = MILESTONES.textureHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available for the sign.');

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = theme.signSurface;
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

export interface MilestoneScene {
  group: THREE.Group;
  /** Update sign labels for the current loop, then lift and fade each sign. */
  update(
    totalDistance: number,
    cameraZ: number,
    grade: number,
    camera: THREE.Camera,
  ): void;
}

export function createMilestones(
  warp: ElevationWarp,
  theme: RenderThemeTokens,
): MilestoneScene {
  const signs: MilestoneSign[] = [];
  const geometry = new THREE.CylinderGeometry(
    MILESTONES.poleRadius,
    MILESTONES.poleRadius,
    MILESTONES.poleHeight,
    MILESTONES.poleRadialSegments,
  );
  const material = new THREE.MeshBasicMaterial({
    color: theme.milestonePole,
    toneMapped: false,
  });
  const count = Math.floor(TRACK_LENGTH / MILESTONES.interval) * 2 + 2;
  const poles = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  const instanceColor = new THREE.Color();
  const routeZ: number[] = [];
  let index = 0;

  for (
    let z = MILESTONES.interval;
    z < TRACK_LENGTH;
    z += MILESTONES.interval
  ) {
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
        ? theme.signMajor
        : rank === 2
          ? theme.signMinor
          : theme.signDefault;

    for (const side of [-1, 1]) {
      const px =
        x + normal.x * (ROAD_HALF_WIDTH + MILESTONES.poleOffset) * side;
      const pz =
        z + normal.z * (ROAD_HALF_WIDTH + MILESTONES.poleOffset) * side;
      matrix.makeTranslation(px, MILESTONES.poleY, pz);
      poles.setMatrixAt(index, matrix);
      instanceColor.set(signColor);
      poles.setColorAt(index, instanceColor);
      routeZ.push(z);
      index += 1;
    }

    const signMaterial = new THREE.SpriteMaterial({
      map: makeSignTexture(
        formatMilestone(z),
        signColor,
        rank === 3,
        theme,
      ),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    });
    const sprite = new THREE.Sprite(signMaterial);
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
    signs.push({
      sprite,
      material: signMaterial,
      baseZ: z,
      color: signColor,
      big: rank === 3,
    });
  }

  poles.count = index;
  poles.instanceMatrix.needsUpdate = true;
  if (poles.instanceColor) poles.instanceColor.needsUpdate = true;
  addRouteZAttribute(geometry, routeZ, true);
  installInstancedElevationWarp(material, warp);
  poles.frustumCulled = false;

  const group = new THREE.Group();
  group.add(poles);
  for (const sign of signs) group.add(sign.sprite);

  let loop = 0;

  function relabel(nextLoop: number): void {
    for (const sign of signs) {
      const label = formatMilestone(nextLoop * TRACK_LENGTH + sign.baseZ);
      sign.material.map?.dispose();
      sign.material.map = makeSignTexture(
        label,
        sign.color,
        sign.big,
        theme,
      );
      sign.material.needsUpdate = true;
    }
  }

  return {
    group,
    update(totalDistance, cameraZ, grade, camera) {
      const nextLoop = Math.floor(totalDistance / TRACK_LENGTH);
      if (nextLoop !== loop) {
        loop = nextLoop;
        relabel(loop);
      }

      for (const sign of signs) {
        sign.sprite.position.y =
          MILESTONES.spriteY +
          elevationLiftAt(sign.baseZ, cameraZ, grade, TRACK_LENGTH);
        const distance = camera.position.distanceTo(sign.sprite.position);
        const fade =
          1 -
          smoothstep(MILESTONES.fadeNear, MILESTONES.fadeFar, distance);
        sign.material.opacity = fade;
        sign.sprite.visible = fade > MILESTONES.visibilityThreshold;
      }
    },
  };
}
