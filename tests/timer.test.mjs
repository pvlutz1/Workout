import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesBetween, nextCues, timerState } from '../docs/js/core/timer.js';

const PLAN = { totalSec: 180, phaseSec: 30 };

test('the clock comes from the start time, however long nothing ran', () => {
  assert.deepEqual(timerState(PLAN, 1000, 1000), { elapsedSec: 0, remainingSec: 180, done: false });
  assert.deepEqual(timerState(PLAN, 1000, 66500), { elapsedSec: 65.5, remainingSec: 114.5, done: false });
});

test('stops at the end when the phone wakes after it', () => {
  assert.deepEqual(timerState(PLAN, 0, 500000), { elapsedSec: 180, remainingSec: 0, done: true });
});

test('a clock set backwards never shows less than zero', () => {
  assert.equal(timerState(PLAN, 5000, 1000).elapsedSec, 0);
});

test('three short beeps lead to a change tone', () => {
  assert.deepEqual([25.5, 26.5, 27.5, 28.5, 29.5].flatMap((sec) => cuesBetween(PLAN, sec, sec + 1)), [
    { atSec: 27, kind: 'count' },
    { atSec: 28, kind: 'count' },
    { atSec: 29, kind: 'count' },
    { atSec: 30, kind: 'change' },
  ]);
});

test('the last change is the finish', () => {
  assert.deepEqual(cuesBetween(PLAN, 179.5, 180), [{ atSec: 180, kind: 'finish' }]);
});

test('back-to-back checks play each cue exactly once', () => {
  assert.deepEqual(cuesBetween(PLAN, 26.9, 27), [{ atSec: 27, kind: 'count' }]);
  assert.deepEqual(cuesBetween(PLAN, 27, 27.1), []);
});

test('cues missed while the phone was locked stay silent', () => {
  assert.deepEqual(cuesBetween(PLAN, 10, 60.2), [{ atSec: 60, kind: 'change' }]);
});

test('cues are handed over early with an exact delay, so uneven checks still give even beeps', () => {
  const heard = [];
  let plannedUpTo = 0;
  // Checks arrive late and unevenly, as they do on a busy phone.
  for (const elapsed of [26.03, 26.71, 26.94, 27.31, 27.72, 27.99, 28.4, 28.78, 29.05, 29.77, 30.2]) {
    const next = nextCues(PLAN, plannedUpTo, elapsed);
    plannedUpTo = next.plannedUpTo;
    for (const { kind, delaySec } of next.cues) heard.push([Number((elapsed + delaySec).toFixed(6)), kind]);
  }
  assert.deepEqual(heard, [[27, 'count'], [28, 'count'], [29, 'count'], [30, 'change']]);
});

test('a cue that is slightly overdue plays at once', () => {
  assert.deepEqual(nextCues(PLAN, 20, 27.2).cues, [{ kind: 'count', delaySec: 0 }]);
});

test('the finish is handed over once and nothing follows it', () => {
  const next = nextCues(PLAN, 179.5, 179.9);
  assert.deepEqual(next.cues.map(({ kind }) => kind), ['finish']);
  assert.deepEqual(nextCues(PLAN, next.plannedUpTo, 180).cues, []);
});
