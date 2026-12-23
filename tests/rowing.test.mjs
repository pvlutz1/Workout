import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  averageRate, bestRow, createRow, describeBest, describeRow, formatReading, makePiece, makeRowSteps, newActiveRow, newRowReview,
  pieceName, rowSummary, sortRows, splitOf, toMeters, whyNoBest,
} from '../docs/js/core/rowing.js';
import { mainAction, nextSounds, pauseWhereSeen, sessionState } from '../docs/js/core/session.js';

const T0 = Date.parse('2027-01-04T10:00:00.000Z');
const at = (sec) => new Date(T0 + sec * 1000).toISOString();
const FIVE = makePiece('500m');
const HALF_HOUR = makePiece('30min');

// Plays events given as [type, second], counted from the tap on Start. The row
// itself starts after the countdown of 5 seconds.
function play(piece, taps = [], review = {}) {
  const steps = makeRowSteps(piece);
  const first = newActiveRow(piece, 'UTC', at(0));
  const active = {
    ...first,
    events: [...first.events, ...taps.map(([type, sec]) => ({ type, at: at(sec) }))],
    review: { ...newRowReview('m'), ...review },
  };
  return {
    active, steps,
    state: (sec) => sessionState(undefined, steps, active.events, T0 + sec * 1000),
    row: (sec) => createRow(active, steps, 'r-1', at(sec)),
  };
}
const row = (changes = {}) => ({
  ...play(FIVE, [['stop', 105]], { distance: 500 }).row(200), ...changes,
});

test('2,000 m in 8:00 is 2:00.0 per 500 m, and 240 strokes are 30 per minute', () => {
  const done = play(makePiece('2k'), [['stop', 485]], { distance: 2000, strokes: 240 }).row(500);
  assert.equal(done.durationSec, 480);
  assert.equal(splitOf(done), 120);
  assert.equal(averageRate(done), 30);
  assert.equal(rowSummary(done), '2,000 m · 8:00.0 · 2:00.0 /500 m');
});

test('a count/min that was entered is used before the strokes', () => {
  assert.equal(averageRate(row({ strokeRate: 28, strokes: 100 })), 28);
  assert.equal(averageRate(row()), null);
});

test('a row without a distance has no split and no best', () => {
  const done = row({ distanceMeters: null });
  assert.equal(splitOf(done), null);
  assert.equal(whyNoBest(done), 'noDistance');
  assert.equal(bestRow([done], '500m'), null);
  assert.equal(rowSummary(done), '1:40.0');
});

test('a faster 500 m replaces the best, and a slower or equal one does not', () => {
  const first = row({ id: 'a', durationSec: 110, startedAt: at(0) });
  const slower = row({ id: 'b', durationSec: 120, startedAt: at(1000) });
  const equal = row({ id: 'c', durationSec: 110, startedAt: at(2000) });
  const faster = row({ id: 'd', durationSec: 109.9, startedAt: at(3000) });
  assert.equal(bestRow([equal, slower, first], '500m').id, 'a');
  assert.equal(bestRow([first, slower, equal, faster], '500m').id, 'd');
  assert.equal(bestRow([first], '2k'), null);
});

test('only a distance from the target up to 2% over counts', () => {
  const reason = (distanceMeters) => whyNoBest(row({ distanceMeters }));
  assert.deepEqual([480, 499.9, 500, 510, 510.1].map(reason), ['short', 'short', null, null, 'long']);
});

test('a row that was paused, or a custom piece, sets no best', () => {
  assert.equal(whyNoBest(row({ pausedSec: 3 })), 'paused');
  assert.equal(whyNoBest(play(makePiece('distance', 1200), [['stop', 305]], { distance: 1200 }).row(400)), 'custom');
});

test('the 30 min best is the longest distance of a completed piece', () => {
  const full = (id, distance) => ({ ...play(HALF_HOUR, [], { distance }).row(2000), id });
  assert.equal(full('a', 6000).durationSec, 1800);
  assert.equal(bestRow([full('a', 6000), full('b', 6400), full('c', 6100)], '30min').id, 'b');
  const early = play(HALF_HOUR, [['pause', 1705], ['end', 1710]], { distance: 7000 }).row(2000);
  assert.equal(early.durationSec, 1700);
  assert.equal(whyNoBest(early), 'early');
});

test('a custom piece of a standard length is that standard piece', () => {
  assert.deepEqual(makePiece('distance', 2000), makePiece('2k'));
  assert.deepEqual(makePiece('time', 1800), HALF_HOUR);
  assert.deepEqual(makePiece('distance', 1200), { pieceType: 'distance', targetMeters: 1200, targetSec: null });
  assert.deepEqual(['500m', '2k', '5k', '30min'].map((type) => pieceName(makePiece(type))), ['500 m', '2k', '5k', '30 min']);
  assert.equal(pieceName(makePiece('distance', 1200)), '1,200 m');
  assert.equal(pieceName(makePiece('time', 720)), '12:00');
});

test('monitor distances become meters', () => {
  assert.equal(toMeters(500, 'm', FIVE), 500);
  assert.equal(toMeters(1.2, 'km', FIVE), 1200);
  assert.equal(toMeters(1, 'mi', FIVE), 1609.3);
});

test('a target that the monitor can only show rounded counts as reached', () => {
  assert.equal(formatReading(500, 'mi'), '0.31 mi');
  assert.equal(toMeters(0.31, 'mi', FIVE), 500);
  assert.equal(toMeters(0.3, 'mi', FIVE), 482.8);
  assert.equal(toMeters(3.11, 'mi', makePiece('5k')), 5000);
  assert.equal(toMeters(0.48, 'km', FIVE), 480);
  assert.equal(toMeters(499, 'm', FIVE), 499);
});

test('a distance piece counts up after the countdown until Stop', () => {
  const running = play(FIVE);
  const waiting = describeRow(FIVE, running.steps, running.state(0), 'mi');
  assert.deepEqual([waiting.phase, waiting.phaseWord, waiting.clock], ['countdown', 'Get ready', '0:05']);
  const rowing = describeRow(FIVE, running.steps, running.state(70.9), 'mi');
  assert.deepEqual([rowing.phase, rowing.phaseWord, rowing.clock], ['work', 'Row', '1:05']);
  assert.equal(rowing.next, 'Tap Stop when the monitor shows 0.31 mi');
  assert.equal(mainAction(running.state(2), undefined), null);
  assert.equal(mainAction(running.state(70), undefined), 'stop');
  const stopped = play(FIVE, [['stop', 112.44]], { distance: 500 });
  assert.equal(stopped.state(5000).isComplete, true);
  assert.equal(stopped.row(200).durationSec, 107.4);
});

test('a time piece counts down, beeps at the end and stops by itself', () => {
  const piece = makePiece('time', 60);
  const { state, steps } = play(piece);
  assert.equal(describeRow(piece, steps, state(5), null).clock, '1:00');
  assert.equal(describeRow(piece, steps, state(63.5), null).clock, '0:02');
  assert.equal(mainAction(state(30), undefined), null);
  assert.equal(state(65).isComplete, true);
  const kinds = [];
  let planned = null;
  for (let sec = 60; sec < 66; sec += 0.1) {
    const next = nextSounds(steps, state(sec), planned);
    planned = next.planned;
    kinds.push(...next.cues.map(({ kind }) => kind));
  }
  assert.deepEqual(kinds, ['count', 'count', 'count', 'finish']);
});

test('a pause stops the clock and is noted, unless nothing was rowed after it', () => {
  const paused = play(FIVE, [['pause', 55], ['resume', 85], ['stop', 135]]).row(200);
  assert.deepEqual([paused.durationSec, paused.pausedSec], [100, 30]);
  const inCountdown = play(FIVE, [['pause', 2], ['resume', 20], ['stop', 123]]).row(200);
  assert.deepEqual([inCountdown.durationSec, inCountdown.pausedSec], [100, 0]);
  const ended = play(FIVE, [['pause', 105], ['end', 130]]).row(200);
  assert.deepEqual([ended.durationSec, ended.pausedSec], [100, 0]);
});

test('after the site was closed the row waits where it was last seen', () => {
  const { active, steps } = play(FIVE);
  const back = pauseWhereSeen({ ...active, seenAt: at(45) });
  assert.equal(sessionState(undefined, steps, back.events, T0 + 9e6).totalMs, 40_000);
});

test('the saved row keeps what was entered', () => {
  const { id, startedAt, timeZone, pieceType, targetMeters, targetSec, distanceMeters, strokes, strokeRate, resistance, note } =
    play(FIVE, [['stop', 105]], { unit: 'km', distance: 0.5, strokes: 52, resistance: 5, note: ' Legs first ' }).row(200);
  assert.deepEqual(
    [id, startedAt, timeZone, pieceType, targetMeters, targetSec, distanceMeters, strokes, strokeRate, resistance, note],
    ['r-1', at(0), 'UTC', '500m', 500, null, 500, 52, null, 5, 'Legs first'],
  );
});

test('rows are listed newest first', () => {
  assert.deepEqual(sortRows([row({ id: 'a' }), row({ id: 'b', startedAt: at(50) })]).map(({ id }) => id), ['b', 'a']);
});

test('says what a row means for the bests', () => {
  const first = row({ id: 'a', durationSec: 120 });
  assert.equal(describeBest(first, []), 'Your first 500 m best');
  assert.equal(describeBest(row({ id: 'b', durationSec: 112 }), [first]), 'New 500 m best. Before: 2:00.0.');
  assert.equal(describeBest(row({ id: 'b', durationSec: 130 }), [first]), 'Your best 500 m is 2:00.0.');
  assert.equal(describeBest(row({ id: 'b', distanceMeters: 480 }), [first]), "Under 500 m, so it can't be a 500 m best.");
  assert.equal(describeBest(row({ id: 'b', distanceMeters: 520 }), []), "More than 2% over 500 m, so it can't be a 500 m best.");
  assert.equal(describeBest(row({ id: 'b', distanceMeters: null }), [first]), 'No distance, so there is no split and no best.');
  assert.equal(describeBest(row({ id: 'b', pieceType: 'distance', targetMeters: 700 }), [first]), '');
  const half = play(HALF_HOUR, [], { distance: 6000 }).row(2000);
  assert.equal(describeBest({ ...half, id: 'c', distanceMeters: 6100 }, [half]), 'New 30 min best. Before: 6,000 m.');
});
