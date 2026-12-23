import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesBetween, timerState } from '../docs/js/core/timer.js';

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
