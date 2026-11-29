import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CADENCE_HIIT,
  type TimeWorkoutPhase,
  type TimeWorkoutProgram,
} from './program';
import {
  PHASE_ADJUST_SECONDS,
  ProgramScorer,
  cadenceCredit,
  cadenceOnTarget,
  resistanceCredit,
  resistanceOnTarget,
  scoreSample,
} from './program-score';

const steady: TimeWorkoutPhase = {
  id: 'steady',
  title: 'Steady',
  kind: 'warmup',
  durationSec: 30,
  rpm: [80, 90],
  effort: [3, 4],
  focus: '',
};

const fixture: TimeWorkoutProgram = {
  id: 'fixture',
  name: 'Fixture',
  description: '',
  metric: 'time',
  phases: [steady],
};

test('cadence credit is full in band and fades over the near-miss tolerance', () => {
  assert.equal(cadenceCredit(steady, 80), 1);
  assert.equal(cadenceCredit(steady, 85), 1);
  assert.equal(cadenceCredit(steady, 90), 1);
  assert.equal(cadenceCredit(steady, 75), 0.5);
  assert.equal(cadenceCredit(steady, 70), 0);
  assert.equal(cadenceCredit(steady, 95), 0.5);
  assert.equal(cadenceCredit(steady, 100), 0);
  assert.equal(cadenceCredit(steady, 0), 0);
});

test('open-max cadence stays full above the top of the band', () => {
  const sprint = CADENCE_HIIT.phases.find((phase) => phase.rpmOpenMax === true);
  assert.ok(sprint);
  assert.equal(cadenceCredit(sprint, 100), 1);
  assert.equal(cadenceCredit(sprint, 125), 1);
  assert.equal(cadenceCredit(sprint, 95), 0.5);
  assert.equal(cadenceCredit(sprint, 90), 0);
});

test('resistance credit fades around the derived resistance band', () => {
  // Warm-up effort 3–4 maps to 30–40.
  assert.equal(resistanceCredit(steady, 30), 1);
  assert.equal(resistanceCredit(steady, 35), 1);
  assert.equal(resistanceCredit(steady, 40), 1);
  assert.equal(resistanceCredit(steady, 25), 0.5);
  assert.equal(resistanceCredit(steady, 20), 0);
  assert.equal(resistanceCredit(steady, 45), 0.5);
  assert.equal(resistanceCredit(steady, 50), 0);
});

test('on-target flags are strict inside the bands', () => {
  assert.equal(cadenceOnTarget(steady, 80), true);
  assert.equal(cadenceOnTarget(steady, 90), true);
  assert.equal(cadenceOnTarget(steady, 91), false);
  assert.equal(resistanceOnTarget(steady, 30), true);
  assert.equal(resistanceOnTarget(steady, 40), true);
  assert.equal(resistanceOnTarget(steady, 41), false);
});

test('each sample is an even cadence/resistance split', () => {
  const sample = scoreSample(steady, 95, 35);
  assert.equal(sample.credit, 0.75);
  assert.equal(sample.cadenceOnTarget, false);
  assert.equal(sample.resistanceOnTarget, true);
});

test('the scorer skips the opening adjustment seconds of each phase', () => {
  const scorer = new ProgramScorer(fixture);
  let counted = 0;
  for (let second = 0; second < 30; second += 1) {
    if (scorer.sampleAt(second, 85, 35)) counted += 1;
  }

  assert.equal(counted, 30 - PHASE_ADJUST_SECONDS);
  assert.deepEqual(scorer.result(), {
    score: 100,
    cadencePercent: 100,
    resistancePercent: 100,
    samples: 20,
  });
});

test('the score averages near-miss credit over counted seconds', () => {
  const scorer = new ProgramScorer(fixture, 0);
  for (let second = 0; second < 15; second += 1) {
    scorer.sampleAt(second, 85, 35);
  }
  for (let second = 15; second < 30; second += 1) {
    scorer.sampleAt(second, 0, 0);
  }

  assert.deepEqual(scorer.result(), {
    score: 50,
    cadencePercent: 50,
    resistancePercent: 50,
    samples: 30,
  });
});

test('near-miss credit raises the score without inflating on-target percentages', () => {
  const scorer = new ProgramScorer(fixture, 0);
  scorer.sampleAt(0, 95, 35);

  assert.deepEqual(scorer.result(), {
    score: 75,
    cadencePercent: 0,
    resistancePercent: 100,
    samples: 1,
  });
});

test('an empty scorer reports zeroes', () => {
  const scorer = new ProgramScorer(fixture, 0);
  assert.deepEqual(scorer.result(), {
    score: 0,
    cadencePercent: 0,
    resistancePercent: 0,
    samples: 0,
  });
});
