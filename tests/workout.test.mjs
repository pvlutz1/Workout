import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  areBlocks, changeWorkout, circuitOnSec, cleanWorkout, copyName, createWorkout, describeBlock, describeItem,
  deleteWorkout, estimateSec, formatEstimate, isLongerThanSlot, isDeletedFromLibrary, isReady, itemName, moveItem, newBlock, newItem, newWorkout,
  restoreWorkout, sharedSlotSec, sortWorkouts, withPace,
} from '../docs/js/core/workout.js';

const NOW = '2026-12-24T10:00:00.000Z';
const LATER = '2026-12-25T10:00:00.000Z';
const swing = { id: 'e1', name: 'Two-Hand Swing', starterId: 'two-hand-swing', equipment: ['kettlebell'], side: 'both' };
const pullUp = { id: 'e2', name: 'Pull-Up', starterId: 'pull-up', equipment: ['pull-up-bar', 'bodyweight'], side: 'both' };
const plank = { id: 'e3', name: 'Plank', starterId: 'plank', equipment: ['bodyweight'], side: 'both' };
const bandRow = { id: 'e4', name: 'Band Row', starterId: 'band-row', equipment: ['band'], side: 'each' };
const block = (type, exercises = [swing], changes = {}) => {
  const made = newBlock(type, []);
  return { ...made, items: exercises.map((exercise) => newItem(exercise, made)), ...changes };
};
const reps = (count) => ({ kind: 'reps', reps: count });
const item = (changes) => ({ ...newItem(swing, newBlock('circuit', [])), ...changes });

test('a new workout opens with one empty circuit in slots', () => {
  const workout = newWorkout();
  assert.equal(workout.name, '');
  assert.deepEqual(workout.blocks, [
    { id: 'b1', type: 'circuit', pace: 'slots', sets: 5, breakSec: 60, roundsPerSet: 1, items: [] },
  ]);
  assert.equal(isReady(workout), false);
});

test('each new block gets an id the others do not have', () => {
  assert.equal(newBlock('timed', [{ id: 'b1' }, { id: 'b4' }]).id, 'b5');
  assert.equal(newBlock('timed', [{ id: 'warm-up' }]).id, 'b1');
});

test('the example circuit takes 24 minutes, with no break after the last set', () => {
  const circuit = block('circuit', [swing, pullUp, swing, swing]);
  assert.equal(circuitOnSec(circuit), 240);
  assert.equal(estimateSec({ blocks: [circuit] }), 24 * 60);
  assert.equal(formatEstimate(24 * 60), 'about 24 min');
  assert.equal(describeBlock(circuit), '4:00 on, 1:00 break');
});

test('two rounds of 30-second slots are as long as one round of 1-minute slots', () => {
  const circuit = block('circuit', [swing, pullUp, swing, swing], { roundsPerSet: 2 });
  circuit.items.forEach((each) => { each.slotSec = 30; });
  assert.equal(circuitOnSec(circuit), 240);
});

test('estimates an open circuit, a timed block, a reps block and a for-time block', () => {
  const estimate = (made) => estimateSec({ blocks: [made] });
  assert.equal(estimate(withPace(block('circuit'), 'open')), 24 * 60);
  assert.equal(estimate(block('timed', [swing], { workSec: 20, restSec: 10, rounds: 8 })), 230);
  // 3 seconds for each rep, twice as many when each side does them.
  const ten = { items: [item({ target: reps(10) })] };
  assert.equal(estimate(block('reps', [], { ...ten, sets: 3, restSec: 60 })), 3 * 30 + 2 * 60);
  assert.equal(estimate(block('forTime', [], { ...ten, rounds: 4 })), 120);
  const eachSide = { items: [item({ target: reps(10), side: 'each' })] };
  assert.equal(estimate(block('forTime', [], { ...eachSide, rounds: 1 })), 60);
});

test('an empty block adds no time and makes the workout not ready', () => {
  const blocks = [block('circuit', [swing]), withPace(block('circuit', []), 'open')];
  assert.equal(estimateSec({ blocks }), 5 * 60 + 4 * 60);
  assert.equal(isReady({ blocks }), false);
  assert.equal(isReady({ blocks: blocks.slice(0, 1) }), true);
  assert.equal(isReady({ blocks: [] }), false);
});

test('short workouts are not shown as 0 minutes', () => {
  assert.equal(formatEstimate(20), 'under 1 min');
  assert.equal(formatEstimate(89), 'about 1 min');
});

test('a new movement starts with a target, weight and side that suit it', () => {
  const circuit = newBlock('circuit', []);
  assert.deepEqual(newItem(swing, circuit), {
    exerciseId: 'e1', exerciseName: 'Two-Hand Swing', target: reps(10),
    load: { kind: 'kettlebell', count: 1, value: 25, unit: 'lb' }, side: 'both', slotSec: 60,
  });
  assert.deepEqual(newItem(pullUp, circuit).load, { kind: 'none' });
  assert.deepEqual(newItem(plank, circuit).target, { kind: 'time', sec: 30 });
  assert.deepEqual(newItem(bandRow, circuit).load, { kind: 'band', label: '' });
  assert.equal(newItem(bandRow, circuit).side, 'each');
});

test('a new movement gets the same slot as the one before it', () => {
  const circuit = block('circuit', [swing]);
  circuit.items[0].slotSec = 30;
  assert.equal(newItem(pullUp, circuit).slotSec, 30);
});

test('knows whether all movements share one slot length', () => {
  const circuit = block('circuit', [swing, pullUp]);
  assert.equal(sharedSlotSec(circuit), 60);
  circuit.items[0].slotSec = 30;
  assert.equal(sharedSlotSec(circuit), null);
});

test('describes a movement in words', () => {
  const circuit = newBlock('circuit', []);
  const bells = (count, value) => ({ kind: 'kettlebell', count, value, unit: 'lb' });
  assert.equal(describeItem(item({ target: reps(15), load: bells(1, 50) }), circuit), '15 reps · 50 lb · 1:00');
  assert.equal(describeItem(item({ target: reps(1), load: { kind: 'none' } }), circuit), '1 rep · 1:00');
  assert.equal(describeItem(item({ load: bells(2, 25) }), block('forTime')), '10 reps · 2 × 25 lb');
  assert.equal(describeItem(item({ side: 'each', load: { kind: 'band', label: 'green' } }), block('reps')), '10 reps each side · green band');
  assert.equal(describeItem(item({ side: 'alternating', load: { kind: 'band', label: '' } }), block('reps')), '10 reps, alternating · band');
  assert.equal(describeItem(item({ target: { kind: 'time', sec: 30 }, side: 'each', load: { kind: 'none' } }), block('reps')), '0:30 each side');
  assert.equal(describeItem(item({ side: 'each' }), block('timed')), 'each side · 25 lb');
  assert.equal(describeItem(item({ side: 'both', load: { kind: 'none' } }), block('timed')), 'no weight');
});

test('describes each block', () => {
  assert.equal(describeBlock(withPace(block('circuit'), 'open')), '4:00 on, 1:00 break');
  assert.equal(describeBlock(block('circuit', [swing], { breakSec: 0 })), '1:00 on, no break');
  assert.equal(describeBlock(block('circuit', [swing], { sets: 1 })), '1:00 on');
  assert.equal(describeBlock(block('reps', [swing], { sets: 3, restSec: 90 })), '3 sets, 1:30 rest');
  assert.equal(describeBlock(block('timed', [swing], { workSec: 20, restSec: 0, rounds: 8 })), '8 rounds of 0:20, no rest');
  assert.equal(describeBlock(block('forTime', [swing], { rounds: 1 })), '1 round');
});

test('notices a hold that is longer than its slot, counting both sides', () => {
  const circuit = newBlock('circuit', []);
  const hold = (sec, side) => item({ target: { kind: 'time', sec }, side });
  assert.equal(isLongerThanSlot(hold(45, 'both'), circuit), false);
  assert.equal(isLongerThanSlot(hold(45, 'each'), circuit), true);
  assert.equal(isLongerThanSlot(hold(75, 'both'), circuit), true);
  assert.equal(isLongerThanSlot(hold(75, 'both'), withPace(circuit, 'open')), false);
  assert.equal(isLongerThanSlot(item({ target: reps(500) }), circuit), false);
});

test('changing the pace and back keeps the settings', () => {
  const circuit = block('circuit', [swing], { roundsPerSet: 3 });
  const open = withPace(circuit, 'open');
  assert.equal(open.onSec, 240);
  assert.equal(withPace(open, 'slots').roundsPerSet, 3);
});

test('moves a movement to a new place without touching the original list', () => {
  const list = ['a', 'b', 'c', 'd'];
  assert.deepEqual(moveItem(list, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(moveItem(list, 3, 0), ['d', 'a', 'b', 'c']);
  assert.deepEqual(list, ['a', 'b', 'c', 'd']);
});

test('saving tidies the text and leaves out settings the block does not use', () => {
  const open = withPace(block('circuit', [swing]), 'open');
  const clean = cleanWorkout({ name: '  Swing   day ', note: ' Warm up first \n', blocks: [open, { ...block('timed'), id: 'b2' }] });
  assert.equal(clean.name, 'Swing day');
  assert.equal(clean.note, 'Warm up first');
  assert.deepEqual(Object.keys(clean.blocks[0]), ['id', 'type', 'pace', 'sets', 'breakSec', 'onSec', 'items']);
  assert.ok(!('slotSec' in clean.blocks[0].items[0]));
  assert.ok(!('target' in clean.blocks[1].items[0]));
  assert.ok(areBlocks(clean.blocks));
});

test('creates, changes, deletes and restores a workout', () => {
  const made = createWorkout(newWorkout(), 'w1', NOW);
  assert.deepEqual(made, { id: 'w1', ...cleanWorkout(newWorkout()), createdAt: NOW, updatedAt: NOW, deletedAt: null });
  const changed = changeWorkout(made, { ...newWorkout(), name: 'New name' }, LATER);
  assert.deepEqual([changed.id, changed.name, changed.createdAt, changed.updatedAt], ['w1', 'New name', NOW, LATER]);
  assert.equal(made.name, '');
  assert.equal(deleteWorkout(made, LATER).deletedAt, LATER);
  assert.deepEqual(restoreWorkout(deleteWorkout(made, NOW), LATER), { ...made, updatedAt: LATER });
});

test('names a copy so that it differs from every workout in use', () => {
  const named = (...names) => names.map((name) => ({ name, deletedAt: null }));
  assert.equal(copyName('Swings', named('Swings')), 'Swings copy');
  assert.equal(copyName('Swings', named('Swings', 'Swings copy')), 'Swings copy 2');
  assert.equal(copyName('Swings copy', named('Swings', 'Swings copy')), 'Swings copy 2');
  assert.equal(copyName('Swings', [{ name: 'Swings copy', deletedAt: NOW }]), 'Swings copy');
});

test('lists workouts in use, the last changed first, or the deleted ones', () => {
  const list = [
    { id: 'a', updatedAt: NOW, deletedAt: null }, { id: 'b', updatedAt: LATER, deletedAt: null },
    { id: 'c', updatedAt: LATER, deletedAt: LATER },
  ];
  assert.deepEqual(sortWorkouts(list).map(({ id }) => id), ['b', 'a']);
  assert.deepEqual(sortWorkouts(list, { deleted: true }).map(({ id }) => id), ['c']);
});

test('accepts every kind of block it can make', () => {
  const all = [
    block('circuit', [swing, plank, bandRow]), withPace(block('circuit'), 'open'),
    block('reps'), block('timed'), block('forTime', [swing, pullUp]), block('reps', []),
  ].map((made, index) => ({ ...made, id: `b${index}` }));
  assert.ok(areBlocks(all));
  assert.ok(areBlocks([]));
});

test('refuses blocks that the site could not show or run', () => {
  const damage = {
    'not a list': () => ({}),
    'empty block': () => [null],
    'unknown type': (b) => [{ ...b, type: 'yoga' }],
    'type from the language itself': (b) => [{ ...b, type: 'constructor' }],
    'unknown pace': (b) => [{ ...b, pace: 'fast' }],
    'no id': (b) => [{ ...b, id: '' }],
    'same id twice': (b) => [b, b],
    'no sets': (b) => [{ ...b, sets: 0 }],
    'half a set': (b) => [{ ...b, sets: 2.5 }],
    'negative break': (b) => [{ ...b, breakSec: -5 }],
    'no items list': (b) => [{ ...b, items: undefined }],
    'empty item': (b) => [{ ...b, items: [null] }],
    'no name': (b) => [{ ...b, items: [item({ exerciseName: '' })] }],
    'no target': (b) => [{ ...b, items: [item({ target: undefined })] }],
    'zero reps': (b) => [{ ...b, items: [item({ target: reps(0) })] }],
    'reps as text': (b) => [{ ...b, items: [item({ target: reps('10') })] }],
    'unknown load': (b) => [{ ...b, items: [item({ load: { kind: 'barbell' } })] }],
    'three bells': (b) => [{ ...b, items: [item({ load: { kind: 'kettlebell', count: 3, value: 25, unit: 'lb' } })] }],
    'unknown unit': (b) => [{ ...b, items: [item({ load: { kind: 'kettlebell', count: 1, value: 25, unit: 'stone' } })] }],
    'unknown side': (b) => [{ ...b, items: [item({ side: 'left' })] }],
    'no slot': (b) => [{ ...b, items: [item({ slotSec: undefined })] }],
    'two movements in a reps block': () => [block('reps', [swing, pullUp])],
  };
  for (const [name, change] of Object.entries(damage)) {
    assert.equal(areBlocks(change(block('circuit'))), false, name);
  }
});

test('shows the name an exercise has now, and the old one once it is gone', () => {
  const used = item({});
  const now = (changes) => [{ ...swing, name: 'Russian Swing', deletedAt: null, ...changes }];
  assert.equal(itemName(used, now({})), 'Russian Swing');
  assert.equal(itemName(used, []), 'Two-Hand Swing');
  assert.equal(isDeletedFromLibrary(used, now({})), false);
  assert.equal(isDeletedFromLibrary(used, now({ deletedAt: NOW })), true);
  assert.equal(isDeletedFromLibrary(used, []), true);
});
