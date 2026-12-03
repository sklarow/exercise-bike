import assert from 'node:assert/strict';
import test from 'node:test';

import { CLI_CONFIG } from './config/cli.config';
import { DEVICE_CONFIG } from './config/device.config';
import { GRADE_CONFIG } from './config/grade.config';
import { HEART_RATE_CONFIG } from './config/heart-rate.config';
import { TELEMETRY_CONFIG } from './config/telemetry.config';
import { WORKOUT_CONFIG } from './config/workout.config';
import { PROGRAMS, isDistanceProgram } from './domain/workout';

test('workout configuration invariants hold', () => {
  assert.equal(
    WORKOUT_CONFIG.scoring.cadenceWeight +
      WORKOUT_CONFIG.scoring.resistanceWeight,
    1,
  );
  assert.ok(WORKOUT_CONFIG.distanceResistanceTolerance >= 0);
  assert.ok(WORKOUT_CONFIG.tickMs > 0);
  assert.ok(WORKOUT_CONFIG.initialAdjustmentSeconds > 0);
  for (const program of PROGRAMS.filter(isDistanceProgram)) {
    for (const phase of program.phases) {
      assert.ok(
        phase.distanceM > WORKOUT_CONFIG.distanceFreeWindowM,
        `${program.id}/${phase.id} must be longer than the free window`,
      );
    }
  }
});

test('heart-rate zone thresholds are ordered and valid', () => {
  let previous = 0;
  for (const threshold of HEART_RATE_CONFIG.zoneThresholds) {
    assert.ok(threshold > previous && threshold < 1);
    previous = threshold;
  }
  assert.ok(HEART_RATE_CONFIG.minAge < HEART_RATE_CONFIG.defaultAge);
  assert.ok(HEART_RATE_CONFIG.defaultAge < HEART_RATE_CONFIG.maxAge);
});

test('grade bounds agree with the scale endpoints', () => {
  const low =
    (0 - GRADE_CONFIG.neutralResistance) * GRADE_CONFIG.gradePerResistanceLevel;
  const high =
    (100 - GRADE_CONFIG.neutralResistance) *
    GRADE_CONFIG.gradePerResistanceLevel;
  assert.equal(GRADE_CONFIG.minGrade, low);
  assert.equal(GRADE_CONFIG.maxGrade, high);
});

test('telemetry, device, and CLI defaults are positive', () => {
  assert.ok(TELEMETRY_CONFIG.rollingAverageWindowMs > 0);
  assert.ok(TELEMETRY_CONFIG.sessionAverageMaxGapMs > 0);
  assert.ok(DEVICE_CONFIG.companyId > 0);
  assert.ok(DEVICE_CONFIG.ranking.minScore > 0);
  assert.ok(CLI_CONFIG.defaultScanMs > CLI_CONFIG.ftmsFallbackScanMs);
  assert.ok(CLI_CONFIG.connectTimeoutMs > 0);
});
