import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EQUIPMENT, LEVELS, SIDES } from '../docs/js/core/library.js';
import { STARTER_LIBRARY } from '../docs/js/data/starter-library.js';

const named = (name) => STARTER_LIBRARY.find((exercise) => exercise.name === name);
const isOneOf = (options, value) => options.some((option) => option.value === value);

test('has the 90 movements of the spec, each once', () => {
  assert.equal(STARTER_LIBRARY.length, 90);
  for (const field of ['id', 'starterId', 'name']) {
    assert.equal(new Set(STARTER_LIBRARY.map((exercise) => exercise[field])).size, 90, field);
  }
});

test('has the number of movements per level that the spec lists', () => {
  const count = (level) => STARTER_LIBRARY.filter((exercise) => exercise.level === level).length;
  assert.deepEqual(LEVELS.map(({ value }) => count(value)), [37, 36, 17]);
});

test('every movement is complete and has no image', () => {
  for (const exercise of STARTER_LIBRARY) {
    const { name, level, equipment, muscles, instructions, side } = exercise;
    assert.ok(isOneOf(LEVELS, level), name);
    assert.ok(isOneOf(SIDES, side), name);
    assert.ok(equipment.length > 0 && equipment.every((item) => isOneOf(EQUIPMENT, item)), name);
    assert.ok(muscles.length > 0, name);
    assert.ok(instructions.length > 0 && instructions.every((step) => step.length > 10), name);
    assert.doesNotMatch(JSON.stringify(exercise), /image|\.jpg|calories/i, name);
  }
});

test('corrects the ratings the source gets wrong', () => {
  assert.equal(named('Two-Hand Swing').level, 'beginner');
  assert.equal(named('Pull-Up').level, 'intermediate');
  assert.equal(named('Muscle-Up').level, 'expert');
});
