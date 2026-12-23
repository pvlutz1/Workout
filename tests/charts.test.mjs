import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  axisTicks, byWeek, exerciseWeeks, mileWeeks, pacePoints, rangeStart, rowPoints, trainingWeeks, workoutPoints,
} from '../docs/js/core/charts.js';
import { addDays, monthsBefore } from '../docs/js/core/days.js';
import { STANDARD_PIECES } from '../docs/js/core/rowing.js';
import { bell, finishedRow, finishedRun, slotsWorkout } from './helpers.mjs';

// January 4 and 11, 2027 are Mondays.
const TODAY = '2027-01-13';
const at = (day) => `${day}T10:00:00.000Z`;
const FIRST = slotsWorkout({ id: 'a', startedAt: at('2026-12-29'), reps: [[10, 5], [10, 5]], durationSec: 610 });
const SECOND = slotsWorkout({ id: 'b', startedAt: at('2027-01-10'), reps: [[12, 6], [12, 0]], durationSec: 1200, load: bell(50, 2) });
const ofWeek = (weeks, monday) => weeks.find((week) => week.monday === monday).values;

test('ranges start on a Monday, also at the end of a month', () => {
  assert.equal(monthsBefore('2027-05-31', 3), '2027-02-28');
  assert.equal(monthsBefore('2027-01-13', 12), '2026-01-13');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(rangeStart('3m', TODAY), '2026-10-12');
  assert.equal(rangeStart('all', TODAY), null);
});

test('weeks without training are there too, up to this week', () => {
  const weeks = byWeek([FIRST], null, TODAY);
  assert.deepEqual(weeks.map(({ monday }) => monday), ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11']);
  assert.deepEqual(weeks.map(({ entries }) => entries.length), [0, 0, 0, 1, 0, 0]);
  assert.deepEqual(byWeek([FIRST], '2027-01-04', TODAY), []);
  assert.equal(byWeek([finishedRun('n', at('2025-01-06'), 1, 600)], null, TODAY).length, 106);
});

test('minutes per week are split into workouts, rowing and running', () => {
  const data = {
    sessions: [FIRST, SECOND],
    rows: [finishedRow('r', at('2027-01-05'), 480), finishedRow('q', at('2027-01-06'), 125)],
    runs: [finishedRun('n', at('2027-01-09'), 3, 1500)],
  };
  const weeks = trainingWeeks(data, null, TODAY);
  assert.deepEqual(ofWeek(weeks, '2026-12-28'), [10, 0, 0]);
  assert.deepEqual(ofWeek(weeks, '2027-01-04'), [20, 10, 25]);
});

test('an entry belongs to the week it had where it was done', () => {
  const sunday = finishedRun('n', '2027-01-11T03:00:00.000Z', 2, 1200, { timeZone: 'America/New_York' });
  assert.deepEqual(ofWeek(mileWeeks([sunday], null, TODAY), '2027-01-04').map((miles) => miles.toFixed(2)), ['2.00']);
});

test('an exercise shows its reps and heaviest weight per week', () => {
  const lighter = slotsWorkout({ id: 'c', startedAt: at('2027-01-08'), reps: [[8, 1]], load: bell(25) });
  const { reps, seconds, pounds } = exerciseWeeks([FIRST, SECOND, lighter], 'starter-Swing', null, TODAY);
  assert.deepEqual([ofWeek(reps, '2026-12-28'), ofWeek(reps, '2027-01-04')], [[20], [32]]);
  assert.ok(seconds.every(({ values: [value] }) => value === 0));
  assert.deepEqual(pounds, [{ monday: '2026-12-28', value: 50 }, { monday: '2027-01-04', value: 100 }]);
});

test('a saved workout shows its result each time', () => {
  const other = slotsWorkout({ id: 'z', startedAt: at('2026-12-01'), reps: [[50, 50]], slotSec: 30 });
  const { points, changed, measure } = workoutPoints([SECOND, other, FIRST], 'w1', null);
  assert.deepEqual([points.map(({ value }) => value), changed, measure], [[30, 30], 1, 'reps']);
  assert.equal(workoutPoints([SECOND, FIRST], 'w1', '2027-01-04').points.length, 1);
});

test('splits, distances and paces are one point for each time', () => {
  const [short, , , long] = STANDARD_PIECES;
  const rows = [
    finishedRow('b', at('2027-01-05'), 110), finishedRow('a', at('2027-01-01'), 120),
    finishedRow('paused', at('2027-01-02'), 90, { pausedSec: 5 }),
    finishedRow('long', at('2027-01-02'), 1800, { pieceType: '30min', targetMeters: null, targetSec: 1800, distanceMeters: 6100 }),
  ];
  const { points, left } = rowPoints(rows, short, null);
  assert.deepEqual([points.map(({ value }) => value), left], [[120, 110], 1]);
  assert.deepEqual(rowPoints(rows, long, null).points.map(({ value }) => value), [6100]);
  assert.deepEqual(pacePoints([finishedRun('n', at('2027-01-05'), 2, 1200)], null).map(({ value }) => Math.round(value)), [600]);
});

test('the axis has a few round numbers around the values', () => {
  assert.deepEqual(axisTicks(0, 84, { fromZero: true, isWhole: true }), [0, 50, 100]);
  assert.deepEqual(axisTicks(3, 3, { fromZero: true, isWhole: true }), [0, 1, 2, 3]);
  assert.deepEqual(axisTicks(0, 6.25, { fromZero: true }), [0, 2, 4, 6, 8]);
  assert.deepEqual(axisTicks(111, 124, { isTime: true }), [110, 115, 120, 125]);
  assert.deepEqual(axisTicks(1800, 1800, { fromZero: true, isTime: true }), [0, 600, 1200, 1800]);
  for (const [low, high] of [[50, 50], [0.1, 0.1], [7, 9000], [119.6, 119.6]]) {
    for (const options of [{}, { isTime: true }, { isWhole: true }, { fromZero: true }]) {
      const ticks = axisTicks(low, high, options);
      assert.ok(ticks.length >= 2 && ticks.length <= 7, `${ticks}`);
      assert.ok(ticks[0] <= low && ticks.at(-1) >= high && ticks[0] >= 0, `${low} to ${high}: ${ticks}`);
    }
  }
});
