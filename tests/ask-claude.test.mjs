import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AnswerError, makeRequest, readAnswer, similarExercises } from '../docs/js/core/ask-claude.js';
import { areBlocks, estimateSec } from '../docs/js/core/workout.js';
import { STARTER_LIBRARY } from '../docs/js/data/starter-library.js';

const LIBRARY = STARTER_LIBRARY.map((exercise) => ({ ...exercise, deletedAt: null }));
const idOf = (name) => LIBRARY.find((exercise) => exercise.name === name).id;
const bells = (count, value) => ({ kind: 'kettlebell', count, value, unit: 'lb' });
const move = (exercise, changes = {}) => ({
  exercise, target: { kind: 'reps', reps: 10 }, load: { kind: 'none' }, side: 'both', slotSec: 60, ...changes,
});
const circuit = (...items) => ({ type: 'circuit', pace: 'slots', sets: 5, breakSec: 60, roundsPerSet: 1, items });
const answer = (changes = {}) => ({
  name: 'Swing and pull',
  note: 'Warm up first.',
  blocks: [circuit(move('Two-Hand Swing', { load: bells(1, 50) }), move('Pull-Up'))],
  ...changes,
});
const read = (value, choices = {}) =>
  readAnswer(typeof value === 'string' ? value : JSON.stringify(value), LIBRARY, new Map(Object.entries(choices)));
const fails = (value, code, where) => assert.throws(() => read(value), (error) => {
  assert.ok(error instanceof AnswerError, String(error));
  assert.equal(error.code, code);
  if (where) assert.equal(error.where, where);
  return true;
});

test('the request names every exercise in use with its equipment and level, and no deleted one', () => {
  const request = makeRequest(LIBRARY.map((exercise) => (exercise.name === 'Plank' ? { ...exercise, deletedAt: 'x' } : exercise)));
  const line = request.split('\n').find((each) => each.startsWith('- Kettlebell, beginner: '));
  assert.ok(line.includes('Two-Hand Swing'));
  for (const { name } of LIBRARY.filter((exercise) => exercise.name !== 'Plank')) assert.ok(request.includes(name), name);
  assert.doesNotMatch(request, /[;:] Plank(;|\n)/);
  assert.match(request, /two 25 lb and two 50 lb kettlebells/i);
});

test('the form shown in the request is one the site can read', () => {
  const example = /```json\n(.*?)\n```/s.exec(makeRequest(LIBRARY))[1];
  const { workout, missing } = read(
    { ...JSON.parse(example), name: 'Real' }, { 'Name from the list': idOf('Pull-Up'), 'Another name from the list': idOf('Plank') },
  );
  assert.deepEqual(missing, []);
  assert.ok(areBlocks(workout.blocks));
});

test('pasting the request itself says so', () => {
  fails(makeRequest(LIBRARY), 'request');
});

test('reads an answer into a workout the builder can open', () => {
  const { workout, missing } = read(answer());
  assert.deepEqual(missing, []);
  assert.deepEqual(workout, {
    name: 'Swing and pull',
    note: 'Warm up first.',
    blocks: [{
      id: 'b1', type: 'circuit', pace: 'slots', sets: 5, breakSec: 60, roundsPerSet: 1,
      items: [
        { exerciseId: idOf('Two-Hand Swing'), exerciseName: 'Two-Hand Swing', target: { kind: 'reps', reps: 10 }, load: bells(1, 50), side: 'both', slotSec: 60 },
        { exerciseId: idOf('Pull-Up'), exerciseName: 'Pull-Up', target: { kind: 'reps', reps: 10 }, load: { kind: 'none' }, side: 'both', slotSec: 60 },
      ],
    }],
  });
  assert.equal(estimateSec(workout), 14 * 60);
});

test('reads every kind of block', () => {
  const { slotSec, ...item } = move('Plank');
  const { target, ...timed } = item;
  const { workout } = read(answer({ blocks: [
    { type: 'circuit', pace: 'open', sets: 2, breakSec: 30, onSec: 240, items: [item, item] },
    { type: 'reps', sets: 3, restSec: 60, items: [item] },
    { type: 'timed', workSec: 20, restSec: 10, rounds: 8, items: [timed] },
    { type: 'forTime', rounds: 3, items: [item, item] },
  ] }));
  assert.deepEqual(workout.blocks.map(({ id }) => id), ['b1', 'b2', 'b3', 'b4']);
  assert.ok(areBlocks(workout.blocks));
});

test('finds the workout among other words, code marks and spaces from a web page', () => {
  const json = JSON.stringify(answer(), null, 2);
  const texts = [
    `Here is your {25 minute} workout:\n\n\`\`\`json\n${json}\n\`\`\`\n\nWant it {"harder"}?`,
    json.replaceAll('  ', '\u00a0 '),
    JSON.stringify({ workout: answer() }),
    JSON.stringify(answer({ note: 'Say "go" {then} start } \\' })),
  ];
  for (const text of texts) assert.equal(read(text).workout.name, 'Swing and pull', text);
});

test('takes the last workout when a whole conversation is pasted', () => {
  const text = `${makeRequest(LIBRARY)}\n${JSON.stringify(answer({ name: 'First' }))}\nShorter please\n${JSON.stringify(answer({ name: 'Second' }))}`;
  assert.equal(read(text).workout.name, 'Second');
});

test('other text, or half an answer, holds no workout', () => {
  const whole = JSON.stringify(answer(), null, 2);
  const texts = ['', 'Milk, eggs', '{}', '[1]', '{"blocks": 3}', JSON.stringify(answer({ blocks: [] })),
    whole.slice(0, whole.length / 2), whole.slice(0, -2), 'x'.repeat(200_001)];
  for (const text of texts) fails(text, 'none');
});

test('says which part the site cannot use', () => {
  const withItem = (changes) => answer({ blocks: [circuit(move('Pull-Up')), circuit(move('Plank', changes))] });
  const inBlock = (changes) => answer({ blocks: [{ ...circuit(move('Plank')), ...changes }] });
  for (const changes of [{ load: undefined }, { load: { kind: 'barbell' } }, { target: { kind: 'reps', reps: '10' } }, { side: 'left' }, { slotSec: 2 }]) {
    fails(withItem(changes), 'unusable', 'block 2, Plank');
  }
  fails(withItem({ exercise: 5 }), 'unusable', 'block 2, movement 1');
  for (const changes of [{ type: 'yoga' }, { sets: 0 }, { pace: undefined }, { items: null }]) fails(inBlock(changes), 'unusable', 'block 1');
  fails(answer({ blocks: [null] }), 'unusable', 'block 1');
  fails(answer({ blocks: [{ type: 'reps', sets: 3, restSec: 60, items: [move('Plank'), move('Pull-Up')] }] }), 'unusable', 'block 1');
});

test('fills in what is safe to leave out', () => {
  const { note, name, ...rest } = answer({ blocks: [circuit(move('One-Arm Kettlebell Row', { side: undefined, load: bells(1, 25) }))] });
  const { workout } = read(rest);
  assert.deepEqual([workout.name, workout.note], ['', '']);
  assert.equal(workout.blocks[0].items[0].side, LIBRARY.find((exercise) => exercise.name === 'One-Arm Kettlebell Row').side);
});

test('matches names however they are typed', () => {
  assert.deepEqual(read(answer({ blocks: [circuit(move('two hand swing'), move('PULL UP'))] })).missing, []);
});

test('names each exercise that is not in the library once, and uses the one chosen instead', () => {
  const strange = answer({ blocks: [circuit(move('Towel Row'), move('Pull-Up'), move('towel row'), move('Sled Push'))] });
  const first = read(strange);
  assert.equal(first.workout, null);
  assert.deepEqual(first.missing, ['Towel Row', 'Sled Push']);
  const choices = { 'Towel Row': idOf('Gorilla Row') };
  assert.deepEqual(read(strange, choices).missing, ['Sled Push']);
  const { workout } = read(strange, { ...choices, 'Sled Push': idOf('Bear Crawl') });
  assert.deepEqual(workout.blocks[0].items.map(({ exerciseName }) => exerciseName), ['Gorilla Row', 'Pull-Up', 'Gorilla Row', 'Bear Crawl']);
});

test('a deleted exercise counts as missing, also when it was chosen', () => {
  const library = LIBRARY.map((exercise) => (exercise.name === 'Plank' ? { ...exercise, deletedAt: 'x' } : exercise));
  const text = JSON.stringify(answer({ blocks: [circuit(move('Plank'))] }));
  assert.deepEqual(readAnswer(text, library, new Map([['Plank', idOf('Plank')]])).missing, ['Plank']);
});

test('a name from the language itself is an ordinary missing name', () => {
  assert.deepEqual(read(answer({ blocks: [circuit(move('constructor'), move('__proto__'))] })).missing, ['constructor', '__proto__']);
});

test('suggests exercises with a similar name, best first', () => {
  const names = (name) => similarExercises(name, LIBRARY).map((exercise) => exercise.name);
  assert.equal(names('Kettlebell Two-Hand Swings')[0], 'Two-Hand Swing');
  assert.ok(names('Curl and Press').includes('Kettlebell Curl to Press'));
  assert.deepEqual(names('Zercher'), []);
  assert.ok(names('Kettlebell Row').length <= 5);
});
