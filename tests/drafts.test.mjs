import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newWorkout } from '../docs/js/core/workout.js';
import { createDrafts } from '../docs/js/data/drafts.js';

const DRAFT = { ...newWorkout(), name: 'Swings' };
const SAVED = { id: 'w1', updatedAt: '2026-12-24T10:00:00.000Z' };

function memoryStorage(entries = {}) {
  const values = new Map(Object.entries(entries));
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

test('a draft is still there after the site was closed', () => {
  const storage = memoryStorage();
  createDrafts(storage).keep(null, DRAFT);
  createDrafts(storage).keep(SAVED, { ...DRAFT, name: 'Other' });
  const reopened = createDrafts(storage);
  assert.deepEqual(reopened.read(null), DRAFT);
  assert.equal(reopened.read(SAVED).name, 'Other');
  assert.ok([...storage.values.keys()].every((key) => key.startsWith('workout-site-')));
});

test('a dropped draft is gone, and others stay', () => {
  const drafts = createDrafts(memoryStorage());
  drafts.keep(null, DRAFT);
  drafts.keep(SAVED, DRAFT);
  drafts.drop(null);
  assert.equal(drafts.read(null), null);
  assert.ok(drafts.read(SAVED));
});

test('a draft of a workout that has been saved again since is not used', () => {
  const drafts = createDrafts(memoryStorage());
  drafts.keep(SAVED, DRAFT);
  assert.equal(drafts.read({ ...SAVED, updatedAt: '2026-12-25T10:00:00.000Z' }), null);
});

test('a draft that cannot be read is ignored', () => {
  const key = 'workout-site-draft-new';
  for (const text of ['', 'x', 'null', '{}', JSON.stringify({ basedOn: null, workout: { ...DRAFT, blocks: [{}] } })]) {
    assert.equal(createDrafts(memoryStorage({ [key]: text })).read(null), null, text);
  }
});

test('drafts last until the site closes when the browser refuses to keep them', () => {
  const refuse = () => { throw new Error('Refused'); };
  const drafts = createDrafts({ getItem: refuse, setItem: refuse, removeItem: refuse });
  drafts.keep(null, DRAFT);
  assert.deepEqual(drafts.read(null), DRAFT);
  drafts.drop(null);
  assert.equal(drafts.read(null), null);
});
