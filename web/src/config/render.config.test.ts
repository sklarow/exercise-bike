import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CONFETTI_CONFIG,
  GROUND_RENDER_CONFIG,
  RIDE_RENDER_CONFIG,
} from './render.config';

test('ride geometry and camera bounds stay coherent', () => {
  assert.ok(RIDE_RENDER_CONFIG.trackLength > 0);
  assert.ok(RIDE_RENDER_CONFIG.geometryStep > 0);
  assert.ok(RIDE_RENDER_CONFIG.extension > 0);
  assert.ok(RIDE_RENDER_CONFIG.cameraFar > RIDE_RENDER_CONFIG.cameraNear);
  assert.ok(RIDE_RENDER_CONFIG.cameraNear > 0);
  assert.ok(RIDE_RENDER_CONFIG.path.broadWaveLength > 0);
  assert.ok(RIDE_RENDER_CONFIG.path.detailWaveLength > 0);
  assert.ok(RIDE_RENDER_CONFIG.poles.interval > 0);
  assert.ok(RIDE_RENDER_CONFIG.milestones.interval > 0);
  assert.ok(
    RIDE_RENDER_CONFIG.milestones.fadeFar >
      RIDE_RENDER_CONFIG.milestones.fadeNear,
  );
  assert.ok(
    RIDE_RENDER_CONFIG.streaks.respawnMin >
      RIDE_RENDER_CONFIG.streaks.despawnZ,
  );
});

test('ground layers widen away from the road', () => {
  const offsets = GROUND_RENDER_CONFIG.lateralOffsets;
  assert.ok(offsets.length > 1);
  for (let index = 1; index < offsets.length; index += 1) {
    assert.ok(offsets[index] > offsets[index - 1]);
  }
  assert.ok(GROUND_RENDER_CONFIG.objectCount > 0);
  assert.ok(GROUND_RENDER_CONFIG.majorGrid > 1);
  assert.ok(
    GROUND_RENDER_CONFIG.grid.fadeFar > GROUND_RENDER_CONFIG.grid.fadeNear,
  );
});

test('confetti budgets stay bounded', () => {
  assert.ok(CONFETTI_CONFIG.pixelRatioCap >= 1);
  assert.ok(CONFETTI_CONFIG.pixelRatioCap <= 3);
  assert.ok(CONFETTI_CONFIG.scoreMax > 0);
  assert.ok(CONFETTI_CONFIG.baseCount > 0);
  assert.ok(CONFETTI_CONFIG.durationSeconds > 0);
  assert.ok(CONFETTI_CONFIG.maxDeltaSeconds > 0);
  assert.ok(CONFETTI_CONFIG.alphaMin >= 0);
  assert.ok(
    CONFETTI_CONFIG.alphaMin + CONFETTI_CONFIG.alphaSpread <= 1,
  );
  const maximumPieces =
    CONFETTI_CONFIG.baseCount + 100 * CONFETTI_CONFIG.countPerScore;
  assert.ok(maximumPieces <= 300);
});
