import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { readBackup } from '../docs/js/core/backup.js';
import { newWorkout } from '../docs/js/core/workout.js';
import { createStore } from '../docs/js/data/store.js';
import { memoryDatabase } from './helpers.mjs';

const FIELDS = { name: 'Towel Row', level: 'beginner', equipment: ['bodyweight'], muscles: [], instructions: [], side: 'both' };
const day = (number) => `2027-01-${String(number).padStart(2, '0')}T10:00:00.000Z`;

let database;
let store;
let now;

beforeEach(async () => {
  now = day(1);
  database = memoryDatabase();
  store = createStore({ database, now: () => now });
  await store.start();
});

const named = async (name) => (await store.readExercises()).find((exercise) => exercise.name === name);

test('the first start fills the library, and that does not count as a change', async () => {
  assert.equal((await store.readExercises()).length, 90);
  assert.equal((await store.readSettings()).firstChangeAt, null);
});

test('a second start saves nothing and keeps edits', async () => {
  await store.changeExercise((await named('Plank')).id, { level: 'expert' });
  const saves = database.saves;
  await store.start();
  assert.equal(database.saves, saves);
  assert.equal((await named('Plank')).level, 'expert');
});

test('added, changed, deleted and restored exercises are saved', async () => {
  const { id } = await store.addExercise(FIELDS);
  await store.changeExercise(id, { level: 'expert' });
  assert.equal((await named('Towel Row')).level, 'expert');
  await store.deleteExercise(id);
  assert.equal((await named('Towel Row')).deletedAt, now);
  await store.restoreExercise(id);
  assert.equal((await named('Towel Row')).deletedAt, null);
});

test('remembers when the first and the latest change were made', async () => {
  await store.addExercise(FIELDS);
  now = day(2);
  await store.deleteExercise((await named('Plank')).id);
  const { firstChangeAt, lastChangeAt, lastBackupAt } = await store.readSettings();
  assert.deepEqual([firstChangeAt, lastChangeAt, lastBackupAt], [day(1), day(2), null]);
});

test('a failed save is reported and changes nothing', async () => {
  database.failNext = true;
  await assert.rejects(store.addExercise(FIELDS), /full/);
  assert.equal(await named('Towel Row'), undefined);
  assert.equal((await store.readSettings()).lastChangeAt, null);
});

test('replacing with a backup brings back a deleted exercise and removes newer ones', async () => {
  const { id } = await store.addExercise(FIELDS);
  const backup = await store.makeBackup();
  now = day(3);
  await store.deleteExercise(id);
  await store.addExercise({ ...FIELDS, name: 'Later' });
  await store.replaceWith(readBackup(JSON.stringify(backup)));
  assert.equal((await named('Towel Row')).deletedAt, null);
  assert.equal(await named('Later'), undefined);
  const { lastChangeAt, lastBackupAt } = await store.readSettings();
  assert.deepEqual([lastChangeAt, lastBackupAt], [day(1), day(1)]);
});

test('replacing with a backup that lacks some starting exercises adds them', async () => {
  const backup = await store.makeBackup();
  backup.stores.exercises = backup.stores.exercises.slice(5);
  backup.stores.settings = [];
  await store.replaceWith(backup);
  assert.equal((await store.readExercises()).length, 90);
});

test('a failed import changes nothing', async () => {
  const backup = await store.makeBackup();
  await store.addExercise(FIELDS);
  database.failNext = true;
  await assert.rejects(store.replaceWith(backup));
  assert.ok(await named('Towel Row'));
});

test('merging a backup keeps what is here, and says how much it saved', async () => {
  await store.addExercise(FIELDS);
  const backup = await store.makeBackup();
  const other = createStore({ database: memoryDatabase(), now: () => day(4) });
  await other.start();
  await other.addExercise({ ...FIELDS, name: 'Other' });
  assert.equal(await other.mergeWith(backup), 1);
  const names = (await other.readExercises()).filter((exercise) => exercise.source === 'mine').map(({ name }) => name);
  assert.deepEqual(names.sort(), ['Other', 'Towel Row']);
  assert.equal((await other.readSettings()).lastChangeAt, day(4));
  assert.equal(await other.mergeWith(backup), 0);
});

const SWINGS = { ...newWorkout(), name: 'Swings' };
const workoutNames = async () => (await store.readWorkouts()).map(({ name }) => name).sort();

test('added, changed, deleted and restored workouts are saved and count as changes', async () => {
  const { id } = await store.addWorkout(SWINGS);
  assert.equal((await store.readSettings()).lastChangeAt, day(1));
  now = day(2);
  await store.changeWorkout(id, { ...SWINGS, name: 'Swings and pulls' });
  assert.deepEqual(await workoutNames(), ['Swings and pulls']);
  assert.equal((await store.readSettings()).lastChangeAt, day(2));
  await store.deleteWorkout(id);
  assert.equal((await store.readWorkouts())[0].deletedAt, day(2));
  await store.restoreWorkout(id);
  assert.equal((await store.readWorkouts())[0].deletedAt, null);
});

test('changing a copy leaves the original alone', async () => {
  const original = await store.addWorkout(SWINGS);
  const copy = await store.duplicateWorkout(original.id);
  assert.equal(copy.name, 'Swings copy');
  assert.notEqual(copy.id, original.id);
  await store.changeWorkout(copy.id, { ...copy, name: 'Other', blocks: [] });
  assert.deepEqual((await store.readWorkouts()).find(({ id }) => id === original.id), original);
});

test('replacing with a backup brings back a deleted workout', async () => {
  const { id } = await store.addWorkout(SWINGS);
  const backup = await store.makeBackup();
  now = day(3);
  await store.deleteWorkout(id);
  await store.addWorkout({ ...SWINGS, name: 'Later' });
  await store.replaceWith(readBackup(JSON.stringify(backup)));
  assert.deepEqual(await workoutNames(), ['Swings']);
  assert.equal((await store.readWorkouts())[0].deletedAt, null);
});

test('a finished backup is remembered by the time it was made', async () => {
  const { exportedAt } = await store.makeBackup();
  now = day(5);
  await store.noteBackup(exportedAt);
  assert.equal((await store.readSettings()).lastBackupAt, day(1));
});

test('finishing adds the session and clears the unfinished workout in one step', async () => {
  const active = { id: 'active', events: [] };
  await store.saveActive(active);
  assert.equal((await store.readSettings()).lastChangeAt, null);
  database.failNext = true;
  await assert.rejects(store.finishActive((id) => ({ id })));
  assert.deepEqual(await store.readActive(), active);
  assert.deepEqual(await store.readSessions(), []);
  const { id } = await store.finishActive((newId) => ({ id: newId }));
  assert.equal(await store.readActive(), null);
  assert.deepEqual(await store.readSessions(), [{ id }]);
  assert.equal((await store.readSettings()).lastChangeAt, now);
});

test('replacing with a backup keeps the unfinished workout', async () => {
  const backup = await store.makeBackup();
  await store.saveActive({ id: 'active' });
  await store.replaceWith(readBackup(JSON.stringify(backup)));
  assert.deepEqual(await store.readActive(), { id: 'active' });
});

test('the sound setting is remembered and is not a change to back up', async () => {
  await store.changeSound({ volume: 'low' });
  const { sound, lastChangeAt } = await store.readSettings();
  assert.deepEqual([sound, lastChangeAt], [{ mode: 'always', volume: 'low' }, null]);
});

test('a finished row is added, counts as a change and can be deleted', async () => {
  await store.saveActive({ id: 'active' });
  await store.finishActive((id) => ({ id: `row-${id}` }), 'rows');
  assert.equal(await store.readActive(), null);
  const [{ id }] = await store.readRows();
  assert.equal((await store.readSettings()).lastChangeAt, day(1));
  now = day(2);
  await store.deleteRow(id);
  assert.deepEqual(await store.readRows(), []);
  assert.equal((await store.readSettings()).lastChangeAt, day(2));
});

test("the monitor's unit is remembered and is not a change to back up", async () => {
  assert.equal((await store.readSettings()).rowUnit, null);
  await store.changeRowUnit('km');
  const { rowUnit, lastChangeAt } = await store.readSettings();
  assert.deepEqual([rowUnit, lastChangeAt], ['km', null]);
});
