import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildLibrary } from '../tools/build-library.mjs';

const SOURCE = [{
  name: 'Pullups',
  level: 'beginner',
  primaryMuscles: ['lats'],
  secondaryMuscles: ['biceps'],
  instructions: [
    'Grab the bar.  Pull up.',
    'Repeat this motion for the prescribed amount of repetitions.',
    'Good for you. A 150 lb person will burn 300 calories.',
  ],
  images: ['Pullups/0.jpg'],
}];
const PULL_UP = { name: 'Pull-Up', level: 'intermediate', equipment: ['pull-up-bar'], side: 'both', from: 'Pullups' };
const build = (entry) => buildLibrary([entry], SOURCE)[0];

test('takes the text and muscles from the source, and the name and level from our list', () => {
  const { id, ...exercise } = build(PULL_UP);
  assert.deepEqual(exercise, {
    starterId: 'pull-up',
    name: 'Pull-Up',
    level: 'intermediate',
    equipment: ['pull-up-bar'],
    muscles: ['lats', 'biceps'],
    instructions: ['Grab the bar. Pull up.', 'Good for you.'],
    side: 'both',
  });
});

test('gives a movement the same UUID every time, so backups from two phones match', () => {
  assert.match(build(PULL_UP).id, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(build(PULL_UP).id, build({ ...PULL_UP, level: 'expert' }).id);
});

test('uses our own instructions when the list has them', () => {
  const own = build({ ...PULL_UP, from: undefined, muscles: ['lats'], instructions: ['Hang.'] });
  assert.deepEqual(own.instructions, ['Hang.']);
});

test('applies corrections, and stops when the text to correct is gone', () => {
  assert.equal(build({ ...PULL_UP, fix: [['Grab', 'Hold']] }).instructions[0], 'Hold the bar. Pull up.');
  assert.throws(() => build({ ...PULL_UP, fix: [['missing', 'x']] }), /Pull-Up.*missing/);
});

test('stops when the source has no such movement', () => {
  assert.throws(() => build({ ...PULL_UP, from: 'Nope' }), /Nope/);
});
