import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CADENCE_HIIT,
  PROGRAMS,
  isDistanceProgram,
} from '../workout';
import {
  ELEVATION_FADE_END,
  ELEVATION_FADE_START,
  elevationLiftAt,
  gradeForPhase,
  gradeFromResistance,
  programTargetResistance,
  shortestLoopDelta,
} from './grade';

const EPSILON = 1e-12;

function close(actual: number, expected: number): void {
  assert.ok(
    Math.abs(actual - expected) <= EPSILON,
    `expected ${actual} to be within ${EPSILON} of ${expected}`,
  );
}

test('resistance maps linearly around neutral 40', () => {
  close(gradeFromResistance(40), 0);
  close(gradeFromResistance(0), -0.06);
  close(gradeFromResistance(20), -0.03);
  close(gradeFromResistance(60), 0.03);
  close(gradeFromResistance(100), 0.09);
  close(gradeFromResistance(64), 0.036);
});

test('resistance is clamped and unknown readings are flat', () => {
  close(gradeFromResistance(-20), -0.06);
  close(gradeFromResistance(140), 0.09);
  close(gradeFromResistance(undefined), 0);
  close(gradeFromResistance(Number.NaN), 0);
});

test('program phases use the planned resistance band midpoint', () => {
  close(programTargetResistance(CADENCE_HIIT.phases[0]), 35);
  close(programTargetResistance(CADENCE_HIIT.phases[1]), 80);
  close(programTargetResistance(CADENCE_HIIT.phases[8]), 20);

  const expected = [-0.0075, 0.06, 0, 0.0675, 0, 0.075, 0, 0.0825, -0.03];
  CADENCE_HIIT.phases.forEach((phase, index) => {
    close(gradeForPhase(phase), expected[index]);
  });
});

test('distance phases use their exact resistance level for grade', () => {
  for (const program of PROGRAMS.filter(isDistanceProgram)) {
    for (const phase of program.phases) {
      close(programTargetResistance(phase), phase.resistance);
      close(gradeForPhase(phase), gradeFromResistance(phase.resistance));
    }
  }
});

test('loop deltas take the short way around the seam', () => {
  close(shortestLoopDelta(10, 29_990, 30_000), 20);
  close(shortestLoopDelta(29_990, 10, 30_000), -20);
  close(shortestLoopDelta(1_000, 1_000, 30_000), 0);
  close(shortestLoopDelta(0, 25_000, 30_000), 5_000);
});

test('elevation lift pivots at the camera and fades before the far side', () => {
  close(elevationLiftAt(0, 0, 0.09, 30_000), 0);
  close(elevationLiftAt(35, 0, 0.09, 30_000), 3.15);
  close(elevationLiftAt(35, 0, -0.06, 30_000), -2.1);
  close(elevationLiftAt(ELEVATION_FADE_START, 0, 0.09, 30_000), 18);
  close(elevationLiftAt(ELEVATION_FADE_END, 0, 0.09, 30_000), 0);
  close(elevationLiftAt(600, 0, 0.09, 30_000), 0);
});

test('elevation lift stays continuous across the loop seam', () => {
  close(elevationLiftAt(10, 29_990, 0.06, 30_000), 1.2);
  close(
    elevationLiftAt(10, 29_990, 0.06, 30_000),
    elevationLiftAt(30_010, 29_990, 0.06, 30_000),
  );
  close(elevationLiftAt(29_990, 10, 0.06, 30_000), -1.2);
  close(
    elevationLiftAt(29_985, 29_990, 0.06, 30_000),
    elevationLiftAt(-15, 29_990, 0.06, 30_000),
  );
});
