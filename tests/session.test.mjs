import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  areResults, createSession, describeEntries, describeOutcome, isPlan, lastDone, makeResults, thisWeek,
} from '../docs/js/core/results.js';
import {
  describeState, mainAction, makePlan, makeSteps, newActive, nextSounds, pauseWhereSeen, sessionState,
} from '../docs/js/core/session.js';
import { newBlock, newItem } from '../docs/js/core/workout.js';

const T0 = Date.parse('2027-01-04T10:00:00.000Z');
const at = (sec) => new Date(T0 + sec * 1000).toISOString();
const exercise = (id, name, side = 'both') =>
  ({ id, name, starterId: id, equipment: ['bodyweight'], side, level: 'beginner', deletedAt: null });
const LIBRARY = [exercise('swing', 'Swing'), exercise('pull', 'Pull-Up'), exercise('plank', 'Plank'), exercise('row', 'Row', 'each')];
const block = (type, ids, changes = {}, itemChanges = {}) => {
  const made = { ...newBlock(type, []), ...changes };
  return { ...made, items: ids.map((id) => ({ ...newItem(LIBRARY.find((each) => each.id === id), made), ...itemChanges })) };
};

// Plays events given as [type, second], counted from the tap on Start.
function play(blocks, taps = []) {
  const plan = makePlan({ name: 'Test', note: '', blocks: blocks.map((each, index) => ({ ...each, id: `b${index + 1}` })) }, LIBRARY);
  const steps = makeSteps(plan);
  const events = [{ type: 'start', at: at(0) }, ...taps.map(([type, sec]) => ({ type, at: at(sec) }))];
  const stateAt = (sec) => sessionState(plan, steps, [events[0], ...events.slice(1).filter((_, index) => taps[index][1] <= sec)], T0 + sec * 1000);
  return {
    plan, steps, events, stateAt,
    view: (sec) => describeState(plan, steps, stateAt(sec)),
    results: (sec) => makeResults(plan, steps, stateAt(sec).records),
  };
}
const SHORT = () => block('circuit', ['swing', 'pull', 'plank'], { sets: 2, breakSec: 15 }, { slotSec: 20, target: { kind: 'reps', reps: 10 } });
const amounts = ([{ entries }]) => entries.map(({ reps, sec }) => reps ?? sec);

test('the short circuit from the plan runs by itself and ends at 2:15', () => {
  const game = play([SHORT()]);
  assert.equal(game.stateAt(139.9).isOver, false);
  const end = game.stateAt(5000);
  assert.equal(end.isComplete, true);
  assert.equal(end.totalMs, 135_000);
  assert.deepEqual(amounts(game.results(5000)), [10, 10, 10, 10, 10, 10]);
});

test('each moment shows its phase, clock, movement and what comes next', () => {
  const { view } = play([SHORT()]);
  const short = (sec) => {
    const { phase, clock, where, movements, isUpNext, next } = view(sec);
    return [phase, clock, where, movements[0].name, isUpNext, next];
  };
  assert.deepEqual(short(0), ['countdown', '0:05', '', 'Swing', true, '']);
  assert.deepEqual(short(5), ['work', '0:20', 'Set 1 of 2', 'Swing', false, 'Next: Pull-Up, 10 reps']);
  assert.deepEqual(short(24.5), ['work', '0:01', 'Set 1 of 2', 'Swing', false, 'Next: Pull-Up, 10 reps']);
  assert.deepEqual(short(45), ['work', '0:20', 'Set 1 of 2', 'Plank', false, 'Next: break, 0:15']);
  assert.deepEqual(short(66), ['break', '0:14', 'Set 1 of 2', 'Swing', true, '']);
  assert.deepEqual(short(120), ['work', '0:20', 'Set 2 of 2', 'Plank', false, 'Last one']);
});

test('a pause stops the clock, and a skipped movement is logged as not done', () => {
  const { stateAt, results } = play([SHORT()], [['pause', 15], ['resume', 45], ['skip', 60]]);
  assert.equal(stateAt(30).elapsedMs, 10_000);
  assert.equal(stateAt(50).elapsedMs, 15_000);
  // Started at 5, paused for 30, and Pull-Up skipped after 5 of its 20 seconds.
  assert.equal(stateAt(61).step.itemIndex, 2);
  assert.equal(stateAt(5000).totalMs, 120_000);
  assert.deepEqual(amounts(results(5000)), [10, 0, 10, 10, 10, 10]);
});

test('going back to a skipped movement and finishing it logs it as done', () => {
  const { stateAt, results } = play([SHORT()], [['skip', 30], ['back', 34]]);
  assert.deepEqual([stateAt(35).step.itemIndex, stateAt(35).elapsedMs], [1, 1000]);
  assert.equal(stateAt(5000).totalMs, 135_000 + 5000 + 4000);
  assert.deepEqual(amounts(results(5000)), [10, 10, 10, 10, 10, 10]);
});

test('going back to something done and skipping it keeps it done', () => {
  assert.deepEqual(amounts(play([SHORT()], [['back', 26], ['skip', 27]]).results(5000)), [10, 10, 10, 10, 10, 10]);
});

test('going back at the first movement starts it again, not the countdown', () => {
  const { stateAt } = play([SHORT()], [['back', 15]]);
  assert.deepEqual([stateAt(16).index, stateAt(16).elapsedMs], [1, 1000]);
});

test('a skip and a back while paused stay paused', () => {
  const { stateAt } = play([SHORT()], [['pause', 10], ['skip', 12], ['resume', 20]]);
  assert.deepEqual([stateAt(15).paused, stateAt(15).step.itemIndex, stateAt(15).elapsedMs], [true, 1, 0]);
  assert.equal(stateAt(21).elapsedMs, 1000);
});

test('ending early logs what was finished and stops the clock', () => {
  const { stateAt, results } = play([SHORT()], [['pause', 50], ['end', 60]]);
  const end = stateAt(5000);
  assert.deepEqual([end.isOver, end.isComplete, end.totalMs], [true, false, 45_000]);
  assert.deepEqual(amounts(results(5000)), [10, 10, 0, 0, 0, 0]);
});

test('a hold shorter than its slot turns into rest, and leaving then counts as done', () => {
  const holds = block('circuit', ['plank', 'swing'], { sets: 1 }, { slotSec: 60, target: { kind: 'time', sec: 30 } });
  const { view, results } = play([holds], [['skip', 45], ['skip', 50]]);
  assert.deepEqual([view(10).phase, view(10).clock], ['work', '0:25']);
  assert.deepEqual([view(40).phase, view(40).clock, view(40).movements[0].name], ['rest', '0:25', 'Swing']);
  assert.deepEqual(amounts(results(51)), [30, 0]);
});

test('a hold as long as its slot, or longer, has no rest', () => {
  for (const sec of [20, 30]) {
    const { view } = play([block('circuit', ['plank'], { sets: 1 }, { slotSec: 20, target: { kind: 'time', sec } })]);
    assert.deepEqual([view(24).phase, view(24).clock], ['work', '0:01']);
  }
});

test('a reps block waits for Set done, and rest runs by itself', () => {
  const reps = block('reps', ['pull'], { sets: 2, restSec: 30 });
  const { view, stateAt, plan, results } = play([reps], [['setDone', 25], ['setDone', 100]]);
  assert.deepEqual([view(20).clock, mainAction(stateAt(20), plan)], ['0:15', 'setDone']);
  assert.deepEqual([view(26).phase, view(26).clock, mainAction(stateAt(26), plan)], ['rest', '0:29', null]);
  assert.deepEqual([view(90).phase, view(90).where], ['work', 'Set 2 of 2']);
  assert.equal(stateAt(100).isComplete, true);
  assert.deepEqual(amounts(results(100)), [10, 10]);
});

test('an open circuit counts the rounds until time is up', () => {
  const open = block('circuit', ['swing', 'pull'], { pace: 'open', onSec: 60, sets: 2, breakSec: 10 });
  const { view, results, stateAt } = play([open], [['roundDone', 25], ['roundDone', 45], ['roundDone', 70], ['roundDone', 90]]);
  assert.deepEqual([view(46).hint, view(46).movements.length], ['2 rounds done', 2]);
  assert.equal(stateAt(135).isComplete, true);
  // The tap at 70 falls in the break, so it doesn't count.
  assert.deepEqual(results(135)[0].sets, [{ rounds: 2, extraReps: 0 }, { rounds: 1, extraReps: 0 }]);
});

test('a timed block alternates, and each side gets half', () => {
  const timed = block('timed', ['row'], { workSec: 30, restSec: 10, rounds: 2 });
  const { view, results, stateAt } = play([timed], [['skip', 50]]);
  assert.deepEqual([view(5).hint, view(5).clock], ['First side', '0:15']);
  assert.deepEqual([view(20).hint, view(20).clock], ['Switch sides', '0:15']);
  assert.deepEqual([view(36).phase, view(36).where], ['rest', 'Round 1 of 2']);
  assert.equal(stateAt(50).isComplete, true);
  assert.equal(results(50)[0].intervals, 1);
});

test('for time counts up until Finish, with a time for each round', () => {
  const race = block('forTime', ['swing', 'pull'], { rounds: 2 });
  const { view, stateAt, plan, results } = play([race], [['roundDone', 45], ['finish', 95]]);
  assert.equal(mainAction(stateAt(20), plan), 'roundDone');
  assert.deepEqual([view(50).clock, view(50).where, mainAction(stateAt(50), plan)], ['0:45', 'Round 2 of 2', 'finish']);
  const [result] = results(95);
  assert.deepEqual([result.finished, result.totalSec, result.roundSecs], [true, 90, [40, 50]]);
  assert.equal(describeOutcome(plan.blocks[0], result), 'Finished in 1:30');
});

test('the next block waits for a tap and gets its own countdown', () => {
  const { view, stateAt } = play([block('timed', ['swing'], { rounds: 1 }), block('timed', ['pull'], { rounds: 1 })], [['blockStart', 100]]);
  assert.deepEqual([view(60).phase, view(60).clock, view(60).movements[0].name], ['ready', '', 'Pull-Up']);
  assert.equal(view(102).phase, 'countdown');
  assert.equal(view(106).phase, 'work');
  assert.equal(stateAt(135).isComplete, true);
});

test('a clock that is set back never runs backwards', () => {
  const { plan, steps } = play([SHORT()]);
  const events = [{ type: 'start', at: at(0) }, { type: 'pause', at: at(20) }, { type: 'resume', at: at(10) }];
  assert.equal(sessionState(plan, steps, events, T0 + 5000).elapsedMs, 15_000);
});

test('a workout found after the site was closed is paused where it was last seen', () => {
  const { plan } = play([SHORT()]);
  const active = { ...newActive({ workoutId: null, isSaved: false, plan, timeZone: 'UTC' }, at(0)), seenAt: at(30) };
  const found = pauseWhereSeen(active);
  assert.deepEqual(found.events.at(-1), { type: 'pause', at: at(30) });
  assert.equal(pauseWhereSeen(found), found);
  assert.equal(sessionState(plan, makeSteps(plan), found.events, T0 + 9e6).elapsedMs, 5000);
});

// Sounds

function listen({ steps, stateAt }, checks) {
  let planned = null;
  return checks.flatMap((sec) => {
    const next = nextSounds(steps, stateAt(sec), planned);
    planned = next.planned;
    return next.cues.map(({ kind, delaySec }) => [Number((sec + delaySec).toFixed(3)), kind]);
  });
}
const every = (step, to) => Array.from({ length: to / step }, (_, index) => index * step);

test('each phase ends with three beeps and a tone, once each, however uneven the checks are', () => {
  const game = play([block('circuit', ['swing', 'pull'], { sets: 1 }, { slotSec: 10, target: { kind: 'reps', reps: 5 } })]);
  const expected = [
    [2, 'count'], [3, 'count'], [4, 'count'], [5, 'change'], [12, 'count'], [13, 'count'], [14, 'count'], [15, 'change'],
    [22, 'count'], [23, 'count'], [24, 'count'], [25, 'finish'],
  ];
  assert.deepEqual(listen(game, every(0.1, 26)), expected);
  const uneven = every(0.1, 26).filter((_, index) => index % 7 < 2 || index % 5 === 0);
  assert.deepEqual(listen(game, uneven), expected);
});

test('a tone that a slow phone planned too late still sounds, but a long gap stays silent', () => {
  const game = play([SHORT()]);
  assert.deepEqual(listen(game, [4.3, 5.2]), [[5.2, 'change']]);
  assert.deepEqual(listen(game, [6, 40]), []);
});

test('nothing sounds while paused', () => {
  assert.deepEqual(listen(play([SHORT()], [['pause', 1]]), every(0.5, 10)), []);
});

// The log

const finished = (blocks, taps, changes) => {
  const { plan, steps, events } = play(blocks, taps);
  const active = { ...newActive({ workoutId: 'w1', isSaved: true, plan, timeZone: 'UTC' }, at(0)), events, ...changes };
  return createSession(active, steps, 's1', at(5000));
};

test('a session keeps its own copy of the exercises', () => {
  const session = finished([SHORT()]);
  assert.deepEqual([session.status, session.durationSec, session.workoutName], ['complete', 135, 'Test']);
  const { exerciseName, level, equipment } = session.plan.blocks[0].items[0];
  assert.deepEqual([exerciseName, level, equipment], ['Swing', 'beginner', ['bodyweight']]);
  assert.ok(isPlan(session.plan));
  assert.ok(areResults(session.plan, session.results));
});

test('results of every kind of block pass the backup check, and broken ones do not', () => {
  const session = finished([
    SHORT(), block('circuit', ['swing'], { pace: 'open', onSec: 60 }), block('reps', ['plank']), block('timed', ['row']), block('forTime', ['pull']),
  ], [['end', 60]]);
  assert.ok(areResults(session.plan, session.results));
  assert.equal(session.status, 'partial');
  for (const damage of [
    (results) => results.pop(),
    (results) => { results[0].entries[0].reps = -1; },
    (results) => { results[0].entries[0].itemIndex = 9; },
    (results) => { results[1].sets[0].rounds = '2'; },
    (results) => { results[3].loads = []; },
    (results) => { results[4].totalSec = null; },
  ]) {
    const results = structuredClone(session.results);
    damage(results);
    assert.equal(areResults(session.plan, results), false);
  }
});

test('describes sets in few words', () => {
  const bell = { kind: 'kettlebell', count: 1, value: 50, unit: 'lb' };
  const entry = (reps, load = bell) => ({ reps, load });
  assert.equal(describeEntries([entry(15), entry(15), entry(10), entry(0)], 'both'), '2 × 15 reps, 50 lb · 1 × 10 reps, 50 lb · 1 not done');
  assert.equal(describeEntries([{ sec: 30, load: { kind: 'none' } }], 'each'), '1 × 0:30 each side');
});

test('knows when each workout was last done, and counts weeks from Monday', () => {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  const session = (workoutId, date, durationSec = 60) => ({ workoutId, startedAt: date.toISOString(), timeZone, durationSec });
  const at = (...parts) => ({ startedAt: new Date(...parts).toISOString(), timeZone });
  const monday = new Date(2027, 0, 4, 0, 30);
  const sunday = new Date(2027, 0, 3, 23, 30);
  const list = [session('a', monday), session('a', sunday), session(null, sunday)];
  assert.deepEqual([...lastDone(list)], [['a', monday.toISOString()]]);
  assert.deepEqual(thisWeek(list, at(2027, 0, 10, 23, 0)), { count: 1, seconds: 60 });
  assert.equal(thisWeek(list, at(2027, 0, 11, 1, 0)).count, 0);
});
