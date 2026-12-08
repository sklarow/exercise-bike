import assert from 'node:assert/strict';
import test from 'node:test';

import { compareRange } from '../../format/range';
import {
  formatEffort,
  formatResistanceTarget,
  formatRpm,
} from '../../format/workout';
import {
  CADENCE_BLOOM,
  CADENCE_HIIT,
  DISTANCE_FREE_WINDOW_M,
  DISTANCE_RESISTANCE_TOLERANCE,
  NEON_CLIMB,
  NEON_FLOW,
  NEON_FLOW_5K,
  NEON_FLOW_6K,
  NEON_FLOW_8K,
  NEON_START,
  PROGRAMS,
  distanceResistanceBand,
  distanceResistanceOnTarget,
  isDistancePhase,
  isDistanceProgram,
  phaseAt,
  phaseAtDistance,
  programDistance,
  programDuration,
  programLength,
  resistanceBand,
  rpmBand,
} from './index';

test('program totals and phase composition', () => {
  assert.equal(programDuration(CADENCE_HIIT), 600);
  assert.equal(CADENCE_HIIT.phases.length, 9);
  assert.equal(CADENCE_HIIT.phases.filter((phase) => phase.kind === 'interval').length, 4);
  assert.equal(CADENCE_HIIT.phases.filter((phase) => phase.kind === 'recovery').length, 3);
});

test('phaseAt hits the boundaries exactly', () => {
  const start = phaseAt(CADENCE_HIIT, 0);
  assert.equal(start?.phase.id, 'warmup');
  assert.equal(start?.phaseElapsed, 0);

  const warmupEnd = phaseAt(CADENCE_HIIT, 119.9);
  assert.equal(warmupEnd?.phase.id, 'warmup');

  const intervalStart = phaseAt(CADENCE_HIIT, 120);
  assert.equal(intervalStart?.phase.id, 'interval-1');
  assert.equal(intervalStart?.phaseElapsed, 0);
  assert.equal(intervalStart?.totalRemaining, 480);

  assert.equal(phaseAt(CADENCE_HIIT, 179.9)?.phase.id, 'interval-1');
  assert.equal(phaseAt(CADENCE_HIIT, 180)?.phase.id, 'recovery-1');
  assert.equal(phaseAt(CADENCE_HIIT, 599.9)?.phase.id, 'cooldown');
  assert.equal(phaseAt(CADENCE_HIIT, 600), null);
});

test('effort maps to the resistance bands', () => {
  const bands = CADENCE_HIIT.phases.map((phase) => resistanceBand(phase));
  assert.deepEqual(bands, [
    [30, 40],
    [75, 85],
    [35, 45],
    [80, 90],
    [35, 45],
    [85, 95],
    [35, 45],
    [90, 100],
    [15, 25],
  ]);
});

test('cadence bands respect the open sprint max', () => {
  const sprint = CADENCE_HIIT.phases[7];
  assert.deepEqual(rpmBand(sprint, 130), [100, 130]);
  assert.equal(formatRpm(sprint), '100–110+ rpm');
});

test('range comparisons include the open max', () => {
  assert.equal(compareRange(60, 65, 75), 'below');
  assert.equal(compareRange(70, 65, 75), 'on');
  assert.equal(compareRange(80, 65, 75), 'above');
  assert.equal(compareRange(112, 100, 110, false), 'above');
  assert.equal(compareRange(112, 100, 110, true), 'on');
});

test('effort labels match the program table', () => {
  assert.equal(formatEffort(CADENCE_HIIT.phases[0]), '3–4/10');
  assert.equal(formatEffort(CADENCE_HIIT.phases[1]), '8/10');
  assert.equal(formatEffort(CADENCE_HIIT.phases[3]), '8.5/10');
  assert.equal(formatEffort(CADENCE_HIIT.phases[8]), '2/10');
});

test('the distance program has four long segments totalling 3 km', () => {
  assert.equal(NEON_FLOW.metric, 'distance');
  assert.equal(programDistance(NEON_FLOW), 3000);
  assert.equal(programLength(NEON_FLOW), 3000);
  assert.deepEqual(
    NEON_FLOW.phases.map((phase) => phase.distanceM),
    [750, 800, 750, 700],
  );
  assert.ok(
    NEON_FLOW.phases.every(
      (phase) => phase.distanceM >= 700 && phase.distanceM % 10 === 0,
    ),
  );
  assert.equal(DISTANCE_FREE_WINDOW_M, 200);
});

test('the beginner 5 km program keeps the arc with a slight resistance bump', () => {
  assert.equal(NEON_FLOW_5K.metric, 'distance');
  assert.equal(programDistance(NEON_FLOW_5K), 5000);
  assert.equal(programLength(NEON_FLOW_5K), 5000);
  assert.deepEqual(
    NEON_FLOW_5K.phases.map((phase) => phase.title),
    NEON_FLOW.phases.map((phase) => phase.title),
  );
  assert.deepEqual(
    NEON_FLOW_5K.phases.map((phase) => phase.distanceM),
    [1000, 1500, 1500, 1000],
  );
  assert.deepEqual(
    NEON_FLOW_5K.phases.map((phase) => phase.resistance),
    [32, 47, 52, 20],
  );
  NEON_FLOW_5K.phases.forEach((phase, index) => {
    assert.ok(phase.distanceM >= 700 && phase.distanceM % 10 === 0);
    assert.ok(phase.resistance >= NEON_FLOW.phases[index].resistance);
  });

  const start = phaseAtDistance(NEON_FLOW_5K, 0);
  assert.equal(start?.phase.id, 'segment-warmup');
  assert.equal(start?.totalRemaining, 5000);
  assert.equal(
    phaseAtDistance(NEON_FLOW_5K, 1000)?.phase.id,
    'segment-climb-1',
  );
  assert.equal(phaseAtDistance(NEON_FLOW_5K, 5000), null);
});

test('phaseAtDistance hits distance boundaries exactly', () => {
  const start = phaseAtDistance(NEON_FLOW, 0);
  assert.equal(start?.phase.id, 'segment-warmup');
  assert.equal(start?.phaseElapsed, 0);
  assert.equal(start?.totalRemaining, 3000);

  assert.equal(phaseAtDistance(NEON_FLOW, 749.9)?.phase.id, 'segment-warmup');
  const climb = phaseAtDistance(NEON_FLOW, 750);
  assert.equal(climb?.phase.id, 'segment-climb-1');
  assert.equal(climb?.phaseElapsed, 0);
  assert.equal(climb?.totalRemaining, 2250);

  assert.equal(phaseAtDistance(NEON_FLOW, 1550)?.phase.id, 'segment-power');
  assert.equal(phaseAtDistance(NEON_FLOW, 2300)?.phase.id, 'segment-cooldown');
  assert.equal(phaseAtDistance(NEON_FLOW, 2999.9)?.phase.id, 'segment-cooldown');
  assert.equal(phaseAtDistance(NEON_FLOW, 3000), null);
  assert.equal(phaseAtDistance(NEON_FLOW, Number.NaN), null);
  assert.equal(phaseAtDistance(NEON_FLOW, -1), null);
});

test('distance phases show an exact target but accept a one-level tolerance', () => {
  const first = NEON_FLOW.phases[0];
  assert.equal(DISTANCE_RESISTANCE_TOLERANCE, 1);
  assert.equal(formatResistanceTarget(first), '30');
  assert.deepEqual(distanceResistanceBand(first), [29, 31]);
  assert.equal(distanceResistanceOnTarget(first, 30), true);
  assert.equal(distanceResistanceOnTarget(first, 29), true);
  assert.equal(distanceResistanceOnTarget(first, 31), true);
  assert.equal(distanceResistanceOnTarget(first, 28), false);
  assert.equal(distanceResistanceOnTarget(first, 32), false);
  assert.equal(distanceResistanceOnTarget(first, 30.4), true);
  assert.equal(distanceResistanceOnTarget(first, undefined), false);
  assert.equal(distanceResistanceOnTarget(first, Number.NaN), false);
  assert.equal(formatResistanceTarget(CADENCE_HIIT.phases[0]), '30–40');
});

test('catalog order and ids are stable', () => {
  assert.deepEqual(
    PROGRAMS.map((program) => [program.id, program.name]),
    [
      ['neon-start-10', 'Neon Start'],
      ['cadence-bloom-12', 'Cadence Bloom'],
      ['neon-climb-15', 'Neon Climb'],
      ['cadence-hiit-10', 'Cadence HIIT'],
      ['neon-flow-30', 'Neon Flow'],
      ['neon-flow-50', 'Neon Flow 5K'],
      ['neon-flow-60', 'Neon Flow 6K'],
      ['neon-flow-80', 'Neon Flow 8K'],
    ],
  );
  assert.equal(new Set(PROGRAMS.map((program) => program.id)).size, PROGRAMS.length);
});

test('catalog programs share well-formed phase structure', () => {
  for (const program of PROGRAMS) {
    assert.ok(program.phases.length > 0);
    assert.equal(program.phases[0].kind, 'warmup');
    assert.equal(program.phases[program.phases.length - 1].kind, 'cooldown');
    assert.equal(
      new Set(program.phases.map((phase) => phase.id)).size,
      program.phases.length,
    );
    for (const phase of program.phases) {
      assert.ok(phase.id.length > 0);
      assert.ok(phase.title.length > 0);
      assert.equal(isDistancePhase(phase), isDistanceProgram(program));
      if (isDistancePhase(phase)) {
        assert.ok(Number.isInteger(phase.resistance));
        assert.ok(phase.resistance >= 0 && phase.resistance <= 100);
        assert.ok(phase.distanceM > DISTANCE_FREE_WINDOW_M);
        assert.ok(phase.distanceM >= 700);
        assert.equal(phase.distanceM % 10, 0);
      } else {
        assert.ok(Number.isInteger(phase.durationSec) && phase.durationSec > 0);
        assert.ok(phase.rpm[0] > 0 && phase.rpm[0] <= phase.rpm[1]);
        assert.ok(
          phase.effort[0] >= 0 &&
            phase.effort[0] <= phase.effort[1] &&
            phase.effort[1] <= 10,
        );
        const [low, high] = resistanceBand(phase);
        assert.ok(low >= 0 && high <= 100);
        assert.ok(phase.focus.length > 0);
      }
    }
  }
});

test('beginner timed programs are gentle and whole-minute', () => {
  const cases = [
    {
      program: NEON_START,
      durations: [180, 90, 60, 90, 60, 120],
      intervals: 2,
      recoveries: 2,
    },
    {
      program: CADENCE_BLOOM,
      durations: [120, 60, 60, 60, 60, 60, 60, 60, 180],
      intervals: 4,
      recoveries: 3,
    },
    {
      program: NEON_CLIMB,
      durations: [180, 120, 120, 120, 120, 240],
      intervals: 2,
      recoveries: 2,
    },
  ];

  for (const { program, durations, intervals, recoveries } of cases) {
    assert.equal(program.metric, 'time');
    assert.deepEqual(
      program.phases.map((phase) => phase.durationSec),
      durations,
    );
    assert.equal(programDuration(program), durations.reduce((a, b) => a + b, 0));
    assert.equal(programDuration(program) % 60, 0);
    assert.equal(
      program.phases.filter((phase) => phase.kind === 'interval').length,
      intervals,
    );
    assert.equal(
      program.phases.filter((phase) => phase.kind === 'recovery').length,
      recoveries,
    );
    for (const phase of program.phases) {
      assert.ok(phase.durationSec >= 30);
      assert.ok(phase.rpm[1] <= 85);
      assert.ok(phase.effort[1] <= 5.5);
      const [, high] = resistanceBand(phase);
      assert.ok(high <= 55);
    }
  }
});

test('beginner distance programs step from 6 km to 8 km', () => {
  const cases = [
    {
      program: NEON_FLOW_6K,
      titles: ['Warm-Up', 'First Glow', 'Power Push', 'Cool-Down'],
      distances: [1000, 2000, 2000, 1000],
      resistances: [30, 42, 46, 20],
      total: 6000,
      intervals: 2,
    },
    {
      program: NEON_FLOW_8K,
      titles: ['Warm-Up', 'First Glow', 'Power Push', 'Steady Glow', 'Cool-Down'],
      distances: [1500, 2000, 2000, 1500, 1000],
      resistances: [30, 40, 45, 38, 20],
      total: 8000,
      intervals: 3,
    },
  ];

  for (const { program, titles, distances, resistances, total, intervals } of cases) {
    assert.equal(program.metric, 'distance');
    assert.deepEqual(
      program.phases.map((phase) => phase.title),
      titles,
    );
    assert.deepEqual(
      program.phases.map((phase) => phase.distanceM),
      distances,
    );
    assert.deepEqual(
      program.phases.map((phase) => phase.resistance),
      resistances,
    );
    assert.equal(programDistance(program), total);
    assert.equal(programLength(program), total);
    assert.equal(
      program.phases.filter((phase) => phase.kind === 'interval').length,
      intervals,
    );

    let cumulative = 0;
    for (const phase of program.phases) {
      assert.equal(phaseAtDistance(program, cumulative)?.phase.id, phase.id);
      cumulative += phase.distanceM;
    }
    assert.equal(cumulative, total);
    assert.equal(phaseAtDistance(program, total), null);
  }
});
