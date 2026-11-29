import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  DistanceWorkoutProgram,
  TimeWorkoutProgram,
} from '../domain/workout/types';
import { FakeClock } from './fake-clock';
import {
  WorkoutSession,
  type WorkoutSessionView,
} from './workout-session';

const TIME_PROGRAM: TimeWorkoutProgram = {
  id: 'test-time',
  name: 'Test time',
  description: 'Test program',
  metric: 'time',
  phases: [
    {
      id: 'test-phase',
      title: 'Test phase',
      kind: 'warmup',
      durationSec: 20,
      rpm: [80, 90],
      effort: [5, 5],
      focus: '',
    },
  ],
};

const DISTANCE_PROGRAM: DistanceWorkoutProgram = {
  id: 'test-distance',
  name: 'Test distance',
  description: 'Test program',
  metric: 'distance',
  phases: [
    {
      id: 'test-segment-a',
      title: 'Segment A',
      kind: 'warmup',
      distanceM: 300,
      resistance: 30,
    },
    {
      id: 'test-segment-b',
      title: 'Segment B',
      kind: 'interval',
      distanceM: 300,
      resistance: 45,
    },
  ],
};

function assertClose(actual: number, expected: number): void {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
}

function lastView(views: (WorkoutSessionView | null)[]): WorkoutSessionView {
  const view = views[views.length - 1];
  assert.ok(view);
  return view;
}

test('time sessions arm, pause, resume, score, and finish on the clock', () => {
  const clock = new FakeClock();
  const views: (WorkoutSessionView | null)[] = [];
  const session = new WorkoutSession((view) => views.push(view), clock);

  session.start(TIME_PROGRAM);
  assert.equal(lastView(views).status, 'arming');

  session.setActive(true);
  clock.advance(30_000);
  assert.equal(lastView(views).status, 'running');
  assertClose(lastView(views).elapsed, 0);

  clock.advance(5_000);
  session.pause();
  assert.equal(lastView(views).status, 'manual-paused');
  clock.advance(5_000);
  assertClose(lastView(views).elapsed, 5);

  session.resume();
  clock.advance(2_000);
  assert.equal(lastView(views).status, 'running');
  assertClose(lastView(views).elapsed, 7);

  session.setRideTelemetry(undefined, 45, 85);
  clock.advance(13_000);
  const finished = lastView(views);
  assert.equal(finished.status, 'finished');
  assert.equal(finished.progress, 20);
  assert.equal(finished.score?.samples, 10);

  clock.advance(60_000);
  assert.equal(lastView(views).status, 'finished');
});

test('auto-pause follows activity without advancing the program', () => {
  const clock = new FakeClock();
  const views: (WorkoutSessionView | null)[] = [];
  const session = new WorkoutSession((view) => views.push(view), clock);

  session.start(TIME_PROGRAM);
  session.setActive(true);
  clock.advance(30_000);
  clock.advance(2_000);

  session.setActive(false);
  clock.advance(200);
  const paused = lastView(views);
  assert.equal(paused.status, 'auto-paused');
  const elapsed = paused.elapsed;
  clock.advance(5_000);
  assertClose(lastView(views).elapsed, elapsed);

  session.setActive(true);
  clock.advance(100);
  assert.equal(lastView(views).status, 'running');
});

test('distance sessions require the target resistance outside the free window', () => {
  const clock = new FakeClock();
  const views: (WorkoutSessionView | null)[] = [];
  const session = new WorkoutSession((view) => views.push(view), clock);

  session.start(DISTANCE_PROGRAM);
  session.setActive(true);
  session.setRideTelemetry(0, 30, 80);
  clock.advance(30_000);

  session.setRideTelemetry(10, 30, 80);
  session.setRideTelemetry(20, 30, 80);
  assert.equal(lastView(views).progress, 10);

  session.setRideTelemetry(30, 25, 80);
  assert.equal(lastView(views).progress, 10);
  assert.equal(lastView(views).resistanceBlocked, true);

  session.setRideTelemetry(40, 30, 80);
  assert.equal(lastView(views).progress, 20);

  for (let distance = 50; distance <= 120; distance += 10) {
    session.setRideTelemetry(distance, 30, 80);
  }
  const free = lastView(views);
  assert.equal(free.progress, 100);
  assert.equal(free.freeTransition, true);
  assert.equal(free.nextResistance, 45);

  session.setRideTelemetry(130, 20, 80);
  const credited = lastView(views);
  assert.equal(credited.progress, 110);
  assert.equal(credited.freeTransition, true);
});

test('distance sessions finish at the program total with no score', () => {
  const clock = new FakeClock();
  const views: (WorkoutSessionView | null)[] = [];
  const session = new WorkoutSession((view) => views.push(view), clock);

  session.start(DISTANCE_PROGRAM);
  session.setActive(true);
  session.setRideTelemetry(0, 30, 80);
  clock.advance(30_000);

  session.setRideTelemetry(10, 30, 80);
  session.setRideTelemetry(20, 30, 80);
  for (let distance = 30; distance <= 300; distance += 10) {
    session.setRideTelemetry(distance, 30, 80);
  }
  for (let distance = 310; distance <= 610; distance += 10) {
    session.setRideTelemetry(distance, 45, 80);
  }

  const finished = lastView(views);
  assert.equal(finished.status, 'finished');
  assert.equal(finished.progress, 600);
  assert.equal(finished.score, undefined);
});
