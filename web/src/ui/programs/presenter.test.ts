import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CADENCE_BLOOM,
  CADENCE_HIIT,
  NEON_CLIMB,
  NEON_FLOW,
  NEON_FLOW_5K,
  NEON_FLOW_6K,
  NEON_FLOW_8K,
  NEON_START,
} from '../../../../src/domain/workout';
import type { WorkoutSessionView as ProgramView } from '../../../../src/services/workout-session';
import {
  formatDistance,
  formatProgramAmount,
  formatProgramValue,
  programLengthLabel,
  programSummary,
} from '../format';
import {
  nextLabel,
  programPanelModel,
  scoreGrade,
} from './presenter';

function timeView(patch: Partial<ProgramView> = {}): ProgramView {
  const program = CADENCE_HIIT;
  const phase = program.phases[0];
  return {
    status: 'running',
    program,
    progress: 30,
    total: 600,
    elapsed: 30,
    position: {
      index: 0,
      phase,
      phaseElapsed: 30,
      phaseRemaining: 90,
      totalRemaining: 570,
    },
    next: program.phases[1],
    countdownRemaining: 0,
    waitingForActivity: false,
    showTransition: false,
    ...patch,
  };
}

function distanceView(patch: Partial<ProgramView> = {}): ProgramView {
  const program = NEON_FLOW;
  const phase = program.phases[0];
  return {
    status: 'running',
    program,
    progress: 100,
    total: 3000,
    elapsed: 60,
    position: {
      index: 0,
      phase,
      phaseElapsed: 100,
      phaseRemaining: 650,
      totalRemaining: 2900,
    },
    next: program.phases[1],
    countdownRemaining: 0,
    waitingForActivity: false,
    showTransition: false,
    requiredResistance: 30,
    resistanceBlocked: true,
    ...patch,
  };
}

test('formats program units and summaries', () => {
  assert.deepEqual(formatDistance(999), { value: '999', unit: 'm' });
  assert.deepEqual(formatDistance(1000), { value: '1.00', unit: 'km' });
  assert.deepEqual(formatProgramAmount(CADENCE_HIIT, 30), { value: '0:30' });
  assert.deepEqual(formatProgramAmount(NEON_FLOW, 250), {
    value: '250',
    unit: 'm',
  });
  assert.equal(formatProgramValue(NEON_FLOW, 1500), '1.5 km');
  assert.equal(programLengthLabel(CADENCE_HIIT), '10:00');
  assert.equal(programLengthLabel(NEON_FLOW), '3 km');
  assert.equal(
    programSummary(NEON_FLOW).subtitle,
    '3 km · 2 intervals · 4 segments',
  );
  assert.equal(programLengthLabel(NEON_FLOW_5K), '5 km');
  assert.equal(
    programSummary(NEON_FLOW_5K).subtitle,
    '5 km · 2 intervals · 4 segments',
  );
  assert.equal(
    programSummary(CADENCE_HIIT).subtitle,
    '10 min · 4 intervals · 9 phases',
  );
});

test('beginner program summaries match their arcs', () => {
  const cases = [
    { program: NEON_START, length: '10:00', subtitle: '10 min · 2 intervals · 6 phases' },
    { program: CADENCE_BLOOM, length: '12:00', subtitle: '12 min · 4 intervals · 9 phases' },
    { program: NEON_CLIMB, length: '15:00', subtitle: '15 min · 2 intervals · 6 phases' },
    { program: NEON_FLOW_6K, length: '6 km', subtitle: '6 km · 2 intervals · 4 segments' },
    { program: NEON_FLOW_8K, length: '8 km', subtitle: '8 km · 3 intervals · 5 segments' },
  ];

  for (const { program, length, subtitle } of cases) {
    assert.equal(programLengthLabel(program), length);
    assert.equal(programSummary(program).subtitle, subtitle);
  }
});

test('time program panel presents targets and pause state', () => {
  const running = programPanelModel(timeView());
  assert.ok(running);
  assert.equal(running.phaseTitle, 'Warm-Up');
  assert.equal(running.kindHidden, true);
  assert.equal(running.timer, '1:30');
  assert.equal(running.total, '9:30 left');
  assert.match(running.targetsText, /^Target 80–90 rpm/);
  assert.equal(running.stateNote, '');
  assert.equal(running.pauseState, 'running');

  const paused = programPanelModel(
    timeView({ status: 'manual-paused' }),
  );
  assert.ok(paused);
  assert.equal(paused.stateNote, 'Paused');
  assert.equal(paused.pauseState, 'paused');
  assert.equal(paused.pauseLabel, 'Resume program');
});

test('distance panel shows blocked and free-transition guidance', () => {
  const blocked = programPanelModel(distanceView());
  assert.ok(blocked);
  assert.equal(blocked.kindHidden, true);
  assert.equal(
    blocked.stateNote,
    'Set resistance to 30 to count distance',
  );
  assert.equal(blocked.targetsText, 'Resistance 30');
  assert.equal(nextLabel(distanceView()), 'Next up: First Climb · resistance 45');

  const free = programPanelModel(
    distanceView({
      progress: 600,
      position: {
        index: 0,
        phase: NEON_FLOW.phases[0],
        phaseElapsed: 600,
        phaseRemaining: 150,
        totalRemaining: 2400,
      },
      freeTransition: true,
      nextResistance: 45,
      resistanceBlocked: false,
    }),
  );
  assert.ok(free);
  assert.match(free.stateNote, /^Free 200 m/);
  assert.match(free.targetsText, /^Free 200 m/);
});

test('finished distance panel freezes the result and finish time', () => {
  const model = programPanelModel(
    distanceView({
      status: 'finished',
      progress: 3000,
      elapsed: 600,
      requiredResistance: undefined,
      resistanceBlocked: undefined,
      freeTransition: undefined,
      next: null,
      position: null,
    }),
  );
  assert.ok(model);
  assert.equal(model.kindHidden, true);
  assert.equal(model.phaseTitle, 'Program complete');
  assert.equal(model.timer, '0 m');
  assert.equal(model.total, '3 km done');
  assert.equal(model.stateNote, 'Finish time 10:00');
  assert.equal(model.stopState, 'done');
  assert.equal(model.stopLabel, 'Done');
});

test('score grades use the configured thresholds', () => {
  assert.equal(scoreGrade(95), 'Outstanding');
  assert.equal(scoreGrade(50), 'Good work');
  assert.equal(scoreGrade(0), 'Keep building');
});

