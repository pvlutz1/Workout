import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  changeExercise, createExercise, deleteExercise, findExercises, findSameName,
  planStarterUpdate, readExerciseForm, restoreExercise,
} from '../docs/js/core/library.js';
import { STARTER_DATE, STARTER_LIBRARY } from '../docs/js/data/starter-library.js';

const NOW = '2026-12-24T10:00:00.000Z';
const LATER = '2026-12-25T10:00:00.000Z';
const FIELDS = { name: 'Towel Row', level: 'beginner', equipment: ['bodyweight'], muscles: [], instructions: [], side: 'both' };
const names = (exercises) => exercises.map((exercise) => exercise.name);
const library = planStarterUpdate([], STARTER_LIBRARY, STARTER_DATE);
const find = (filters) => names(findExercises(library, filters));

test('with no filters, lists everything by name', () => {
  assert.equal(find({}).length, 90);
  assert.deepEqual(find({}).slice(0, 2), ['Alternating Floor Press', 'Alternating Kettlebell Press']);
});

test('searching "swing", then kettlebell and beginner, leaves the two-hand swing', () => {
  assert.deepEqual(find({ search: 'swing' }), ['Double Kettlebell Swing', 'One-Arm Kettlebell Swing', 'Two-Hand Swing']);
  assert.deepEqual(find({ search: 'swing', equipment: ['kettlebell'], levels: ['beginner'] }), ['Two-Hand Swing']);
});

test('search ignores capitals, hyphens, spaces and word order', () => {
  for (const search of ['pull-up', 'PULL UP', 'pullup', ' up  pull ']) {
    assert.ok(find({ search }).includes('Pull-Up'), search);
  }
  assert.ok(find({ search: 'farmers' }).includes("Farmer's Carry"));
  assert.ok(find({ search: 'farmer’s' }).includes("Farmer's Carry"));
});

test('two choices of the same kind show movements that match either', () => {
  const found = find({ equipment: ['band', 'pull-up-bar'] });
  assert.ok(found.includes('Band Row') && found.includes('Dead Hang') && !found.includes('Plank'));
});

test('hides deleted exercises, and lists only them when asked', () => {
  const [first, ...rest] = library;
  const list = [deleteExercise(first, NOW), ...rest];
  assert.equal(findExercises(list, {}).length, 89);
  assert.deepEqual(findExercises(list, { deleted: true }), [{ ...first, deletedAt: NOW, updatedAt: NOW }]);
});

test('finds an exercise with the same name, except itself or a deleted one', () => {
  const swing = library.find((exercise) => exercise.name === 'Two-Hand Swing');
  assert.equal(findSameName(library, 'two hand swing'), swing);
  assert.equal(findSameName(library, 'two hand swing', swing.id), undefined);
  assert.equal(findSameName([deleteExercise(swing, NOW)], 'Two-Hand Swing'), undefined);
  assert.equal(findSameName(library, '  '), undefined);
});

test('reads the form: trims, and splits muscles and steps', () => {
  const { fields, problems } = readExerciseForm({
    name: '  Towel   Row ', level: 'beginner', equipment: ['bodyweight'], side: 'each',
    muscles: 'Lats, biceps,, lats ', instructions: 'Hold the towel.\n\n  Pull.  ',
  });
  assert.deepEqual(problems, {});
  assert.deepEqual(fields, {
    name: 'Towel Row', level: 'beginner', equipment: ['bodyweight'], side: 'each',
    muscles: ['lats', 'biceps'], instructions: ['Hold the towel.', 'Pull.'],
  });
});

test('asks for a name and a level', () => {
  const { problems } = readExerciseForm({ name: ' ', level: null, equipment: [], side: 'both', muscles: '', instructions: '' });
  assert.deepEqual(Object.keys(problems), ['name', 'level']);
});

test('a new exercise is marked as mine', () => {
  assert.deepEqual(createExercise(FIELDS, 'id-1', NOW), {
    ...FIELDS, id: 'id-1', source: 'mine', starterId: null, editedByMe: true,
    createdAt: NOW, updatedAt: NOW, deletedAt: null,
  });
});

test('changing keeps the identity and marks it edited, without touching the original', () => {
  const before = structuredClone(library[0]);
  const changed = changeExercise(library[0], { level: 'expert' }, NOW);
  assert.deepEqual(changed, { ...before, level: 'expert', editedByMe: true, updatedAt: NOW });
  assert.deepEqual(library[0], before);
});

test('restoring brings back a deleted exercise', () => {
  const restored = restoreExercise(deleteExercise(library[0], NOW), LATER);
  assert.deepEqual(restored, { ...library[0], updatedAt: LATER });
});

const NEXT_DATE = '2027-02-01T00:00:00.000Z';
const nextStarter = STARTER_LIBRARY.map((starter, index) => (index < 3 ? { ...starter, level: 'expert' } : starter));

test('a second start changes nothing', () => {
  assert.deepEqual(planStarterUpdate(library, STARTER_LIBRARY, STARTER_DATE), []);
});

test('a new starting library updates only what the owner has not edited or deleted', () => {
  const [a, b, c, ...rest] = library;
  const phone = [changeExercise(a, { level: 'beginner' }, NOW), deleteExercise(b, NOW), c, ...rest];
  assert.deepEqual(planStarterUpdate(phone, nextStarter, NEXT_DATE), [{ ...c, level: 'expert', updatedAt: NEXT_DATE, createdAt: NEXT_DATE }]);
});

test('an older library never undoes a newer one', () => {
  const phone = planStarterUpdate([], nextStarter, NEXT_DATE);
  assert.deepEqual(planStarterUpdate(phone, STARTER_LIBRARY, STARTER_DATE), []);
});
