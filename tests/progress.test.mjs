import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listHistory } from '../docs/js/core/history.js';
import {
  bestPlay, comparablePlays, compareWithLast, doneExercises, exerciseHistory, outcomeOf, outcomeText, partsOf, playedWorkouts, poundsOf,
} from '../docs/js/core/progress.js';
import { areResults, correctSession, isPlan } from '../docs/js/core/results.js';
import { correctRow, ROW_FIELDS, reviewOfRow } from '../docs/js/core/rowing.js';
import { bell, finishedRow, finishedRun, finishedWorkout, NO_WEIGHT, planItem, slotsWorkout } from './helpers.mjs';

const day = (number) => `2027-01-${String(number).padStart(2, '0')}T10:00:00.000Z`;
const play = (block, result, changes = {}) => {
  const session = finishedWorkout({ id: 's', startedAt: day(1), blocks: [{ id: 'b1', ...block }], results: [{ blockId: 'b1', ...result }], ...changes });
  assert.ok(isPlan(session.plan) && areResults(session.plan, session.results), 'the test uses data the site could have saved');
  return session;
};
const open = (sets, items = [planItem('Swing'), planItem('Squat', { side: 'each' })]) => play(
  { type: 'circuit', pace: 'open', sets: sets.length, breakSec: 60, onSec: 240, items },
  { sets: sets.map(([rounds, extraReps]) => ({ rounds, extraReps })), loads: items.map(({ load }) => load) },
);
const forTime = (totalSec, { finished = true, reps = 10, ...changes } = {}) => play(
  { type: 'forTime', rounds: 3, items: [planItem('Swing', { target: { kind: 'reps', reps } })] },
  { finished, totalSec, roundSecs: finished ? [20, 40, totalSec - 60] : [20], loads: [bell(25)] }, changes,
);
const text = (session) => outcomeText(outcomeOf(session));

test('each kind of workout gives its own result', () => {
  assert.equal(text(slotsWorkout({ id: 'a', startedAt: day(1), reps: [[15, 6], [15, 5]] })), '41 reps');
  assert.equal(text(open([[3, 0], [2, 7]])), '5 rounds + 7 reps');
  assert.equal(text(forTime(605)), '10:05');
  assert.equal(outcomeOf(forTime(100, { finished: false })).value, null);
  const timed = (reps) => play({ type: 'timed', workSec: 30, restSec: 30, rounds: 8, items: [planItem('Swing')] }, { intervals: 7, reps, loads: [bell(50)] });
  assert.equal(text(timed(null)), '7 rounds');
  const plank = planItem('Plank', { target: { kind: 'time', sec: 45 }, side: 'each' });
  assert.equal(text(play({ type: 'reps', sets: 2, restSec: 30, items: [plank] }, {
    entries: [45, 30].map((sec, set) => ({ itemIndex: 0, set, round: 0, sec, load: NO_WEIGHT })),
  })), '2:30 held');
  assert.deepEqual(partsOf(timed(90)).map(({ reps, sec }) => [reps, sec]), [[90, 210]]);
});

test('reps of an open circuit go to the movements in their order, and each side counts twice', () => {
  const reps = (sets) => partsOf(open(sets)).map((part) => part.reps);
  assert.deepEqual(reps([[2, 0]]), [20, 40]);
  assert.deepEqual(reps([[1, 7]]), [17, 20]);
  assert.deepEqual(reps([[1, 14], [0, 40]]), [30, 54]);
  assert.deepEqual(reps([[0, 0]]), []);
});

test('reps for time count the rounds that were done', () => {
  assert.equal(partsOf(forTime(300))[0].reps, 30);
  assert.equal(partsOf(forTime(300, { finished: false }))[0].reps, 10);
});

test('the best result is the first to reach it, and a faster time wins', () => {
  const sessions = [[1, 300], [2, 280], [3, 280], [4, 290]].map(([number, sec]) => forTime(sec, { id: `s${number}`, startedAt: day(number) }));
  assert.equal(bestPlay(sessions, 'w1').session.id, 's2');
  const rounds = [[[5, 2]], [[5, 9]], [[4, 30]]].map((sets, index) => ({ ...open(sets), id: `r${index}`, startedAt: day(index + 1) }));
  assert.equal(bestPlay(rounds, 'w1').session.id, 'r1');
  assert.equal(bestPlay([forTime(100, { finished: false })], 'w1'), null);
});

test('a workout is only compared while its timing and movements are the same', () => {
  const first = slotsWorkout({ id: 'a', startedAt: day(1), reps: [[10, 5]] });
  const heavier = slotsWorkout({ id: 'b', startedAt: day(2), reps: [[12, 5]], load: bell(100) });
  const faster = slotsWorkout({ id: 'c', startedAt: day(3), reps: [[20, 9]], slotSec: 30 });
  const all = [faster, first, heavier];
  const compared = compareWithLast(heavier, all);
  assert.deepEqual([compared.last.id, compared.isSame, compared.isBest], ['a', true, true]);
  assert.deepEqual([compareWithLast(faster, all).isSame, compareWithLast(faster, all).isBest], [false, false]);
  assert.equal(compareWithLast(first, all), null);
  assert.equal(compareWithLast({ ...first, id: 'x', workoutId: null }, all), null);
  assert.equal(comparablePlays(all, 'w1').changed, 2);
  // The reps are the task in a workout for time, but the result in slots.
  const more = forTime(200, { id: 'b', startedAt: day(2), reps: 12 });
  assert.equal(compareWithLast(more, [more, forTime(300, { id: 'a' })]).isSame, false);
  const target = structuredClone(heavier);
  target.plan.blocks[0].items[0].target.reps = 15;
  assert.equal(compareWithLast(target, [target, first]).isSame, true);
});

test('names and exercises come from the entries themselves', () => {
  const old = slotsWorkout({ id: 'a', startedAt: day(1), reps: [[10, 0]], name: 'Old' });
  const latest = slotsWorkout({ id: 'b', startedAt: day(2), reps: [[10, 5]], name: 'New', load: bell(25, 2) });
  const loose = slotsWorkout({ id: 'c', startedAt: day(3), reps: [[1, 1]], workoutId: null });
  assert.deepEqual(playedWorkouts([old, latest, loose]), [{ workoutId: 'w1', name: 'New' }]);
  assert.deepEqual(doneExercises([old, latest]).map(({ name, times }) => [name, times]), [['Pull-Up', 1], ['Swing', 2]]);
  assert.deepEqual(exerciseHistory([old, latest], 'starter-Swing').map(({ reps, pounds }) => [reps, pounds]), [[10, 50], [10, 50]]);
  assert.equal(exerciseHistory([old, latest], 'starter-Pull-Up')[0].pounds, null);
  assert.equal(poundsOf({ kind: 'kettlebell', count: 1, value: 16, unit: 'kg' }), 35.3);
});

test('one list holds everything, newest first, and can show one type', () => {
  const data = {
    sessions: [slotsWorkout({ id: 'a', startedAt: day(2), reps: [[1, 1]] })],
    rows: [finishedRow('r', day(3), 100)],
    runs: [finishedRun('n', day(1), 3, 1800)],
  };
  assert.deepEqual(listHistory(data).map(({ type, record }) => type + record.id), ['rowr', 'workouta', 'runn']);
  assert.deepEqual(listHistory(data, 'run').map(({ record }) => record.id), ['n']);
});

test('correcting a workout changes its results and nothing else', () => {
  const session = forTime(300, { durationSec: 320 });
  const results = [{ ...session.results[0], totalSec: 280, roundSecs: [] }];
  const corrected = correctSession(session, { results, effort: 8, note: ' ok ' }, day(9));
  assert.deepEqual([corrected.durationSec, corrected.note, corrected.effort, corrected.updatedAt], [300, 'ok', 8, day(9)]);
  assert.deepEqual([corrected.plan, corrected.events, corrected.startedAt], [session.plan, session.events, session.startedAt]);
  assert.ok(areResults(corrected.plan, corrected.results));
  assert.equal(correctSession(session, { ...session, note: '' }, day(9)).durationSec, 320);
});

test('correcting a row keeps the decimals of what was not touched', () => {
  const row = finishedRow('r', day(1), 111.4, { distanceMeters: 503.7, strokeRate: 28 });
  const review = reviewOfRow(row, 'mi');
  assert.equal(review.distance, 0.31);
  assert.equal(correctRow(row, { ...review, durationSec: 111.4 }, day(2)).distanceMeters, 503.7);
  const corrected = correctRow(row, { ...review, unit: 'm', distance: 510, strokeRate: null, durationSec: 109, note: ' x ' }, day(2));
  assert.deepEqual([corrected.distanceMeters, corrected.durationSec, corrected.strokeRate, corrected.note], [510, 109, null, 'x']);
  assert.ok(Object.entries(ROW_FIELDS).every(([name, check]) => check(corrected[name], corrected)));
  assert.equal(correctRow(row, { ...review, distance: null, durationSec: 100 }, day(2)).distanceMeters, null);
  assert.equal(correctRow(finishedRow('r', day(1), 100, { distanceMeters: null }), { ...review, durationSec: 100 }, day(2)).distanceMeters, 500);
});
