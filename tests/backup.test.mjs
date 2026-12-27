import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BackupError, backupFileName, describeBackup, isBackupDue, makeBackup, mergeBackup, readBackup,
} from '../docs/js/core/backup.js';
import { changeExercise, createExercise, deleteExercise, planStarterUpdate } from '../docs/js/core/library.js';
import { SCHEMA_VERSION, STORES } from '../docs/js/core/data-format.js';
import { createWorkout, deleteWorkout, newBlock, newItem } from '../docs/js/core/workout.js';
import { createSession } from '../docs/js/core/results.js';
import { makePlan, makeSteps, newActive } from '../docs/js/core/session.js';
import { createRow, makePiece, makeRowSteps, newActiveRow, newRowReview } from '../docs/js/core/rowing.js';
import { createImportedRun } from '../docs/js/core/runs.js';
import { parseGpx } from '../docs/js/core/gpx.js';
import { measureRun, withSummary } from '../docs/js/core/run.js';
import { gpx, steady } from './helpers.mjs';
import { DATABASE_VERSION } from '../docs/js/data/database.js';
import { STARTER_DATE, STARTER_LIBRARY } from '../docs/js/data/starter-library.js';

const DAY_1 = '2026-12-24T10:00:00.000Z';
const DAY_2 = '2026-12-25T10:00:00.000Z';
const DAY_3 = '2026-12-26T10:00:00.000Z';
const FIELDS = { name: 'Towel Row', level: 'beginner', equipment: [], muscles: [], instructions: [], side: 'both' };
const starters = planStarterUpdate([], STARTER_LIBRARY, STARTER_DATE);
const mine = createExercise(FIELDS, 'id-1', DAY_1);
const settings = { id: 'settings', createdAt: DAY_1, updatedAt: DAY_1, firstChangeAt: DAY_1, lastChangeAt: DAY_1, lastBackupAt: null, sound: { mode: 'unlessSilent', volume: 'high' }, rowUnit: null, widgetCode: null };
const circuit = newBlock('circuit', []);
const workout = createWorkout({ name: 'Swings', note: '', blocks: [{ ...circuit, items: [newItem(starters[0], circuit)] }] }, 'w-1', DAY_1);
const plan = makePlan(workout, starters);
const session = createSession(newActive({ workoutId: 'w-1', isSaved: true, plan, timeZone: 'UTC' }, DAY_1), makeSteps(plan), 's-1', DAY_2);
const piece = makePiece('time', 60);
const activeRow = { ...newActiveRow(piece, 'UTC', DAY_1), review: { ...newRowReview('m'), distance: 250 } };
const row = createRow(activeRow, makeRowSteps(piece), 'r-1', DAY_2);
const measured = withSummary(measureRun(parseGpx(gpx(steady(0, 600)))), { distanceMeters: null, runSec: null });
const { run, route } = createImportedRun(measured, 'UTC', 'run-1', DAY_2);
const data = { exercises: [...starters, mine], workouts: [workout], sessions: [session], rows: [row], runs: [run], routes: [route], settings: [settings] };
const text = (change = () => {}) => {
  const backup = structuredClone(makeBackup(data, DAY_2));
  change(backup);
  return JSON.stringify(backup);
};
const refuses = (input, code) => assert.throws(
  () => readBackup(input),
  (error) => error instanceof BackupError && error.code === code,
);

test('the database and the backups use the same version', () => {
  assert.equal(DATABASE_VERSION, SCHEMA_VERSION);
});

test('a backup holds every store and reads back the same', () => {
  const backup = readBackup(text());
  assert.deepEqual(Object.keys(backup.stores), STORES);
  assert.deepEqual(backup.stores, data);
  assert.equal(backup.schemaVersion, SCHEMA_VERSION);
  assert.equal(backup.exportedAt, DAY_2);
});

test('refuses a file that is not a backup or was cut short', () => {
  for (const input of ['', 'hello', 'null', '[]', '{}', '{"format":"other"}', text().slice(0, -200)]) {
    refuses(input, 'damaged');
  }
});

test('refuses a backup from a newer version of the site', () => {
  refuses(text((backup) => { backup.schemaVersion = SCHEMA_VERSION + 1; }), 'newer');
});

test('reads a backup from version 1, which had no workouts', () => {
  const old = JSON.parse(text());
  old.schemaVersion = 1;
  delete old.stores.workouts;
  delete old.stores.sessions;
  delete old.stores.rows;
  delete old.stores.settings[0].sound;
  delete old.stores.settings[0].rowUnit;
  const backup = readBackup(JSON.stringify(old));
  assert.equal(backup.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(backup.stores, { ...data, workouts: [], sessions: [], rows: [], runs: [], routes: [] });
});

test('reads a backup from version 2, which had no finished workouts or sound setting', () => {
  const old = JSON.parse(text());
  old.schemaVersion = 2;
  delete old.stores.sessions;
  delete old.stores.rows;
  delete old.stores.settings[0].sound;
  delete old.stores.settings[0].rowUnit;
  assert.deepEqual(readBackup(JSON.stringify(old)).stores, { ...data, sessions: [], rows: [], runs: [], routes: [] });
});

test('reads a backup from version 3, which had no rows or rower unit', () => {
  const old = JSON.parse(text());
  old.schemaVersion = 3;
  delete old.stores.rows;
  delete old.stores.settings[0].rowUnit;
  assert.deepEqual(readBackup(JSON.stringify(old)).stores, { ...data, rows: [], runs: [], routes: [] });
});

test('reads a backup from version 4, which had no runs', () => {
  const old = JSON.parse(text());
  old.schemaVersion = 4;
  delete old.stores.runs;
  delete old.stores.routes;
  assert.deepEqual(readBackup(JSON.stringify(old)).stores, { ...data, runs: [], routes: [] });
});

test('a backup from version 5 gets the sound that leaves music on, and keeps its volume', () => {
  const old = JSON.parse(text());
  old.schemaVersion = 5;
  old.stores.settings[0].sound = { mode: 'always', volume: 'low' };
  assert.deepEqual(readBackup(JSON.stringify(old)).stores, { ...data, settings: [{ ...settings, sound: { mode: 'unlessSilent', volume: 'low' } }] });
});

test('reads a backup from version 6, which had no widget code', () => {
  const old = JSON.parse(text());
  old.schemaVersion = 6;
  delete old.stores.settings[0].widgetCode;
  assert.deepEqual(readBackup(JSON.stringify(old)).stores, data);
});

test('a backup from version 7 loses its widget code, which was for another service', () => {
  const old = JSON.parse(text());
  old.schemaVersion = 7;
  old.stores.settings[0].widgetCode = 'a-code-of-the-older-kind';
  assert.deepEqual(readBackup(JSON.stringify(old)).stores, data);
});

test('an unfinished workout stays out of backups', () => {
  assert.equal('active' in makeBackup({ ...data, active: [{ id: 'active' }] }, DAY_2).stores, false);
});

test('refuses a version that never existed', () => {
  refuses(text((backup) => { backup.schemaVersion = 0; }), 'damaged');
});

test('refuses the whole backup when any part of it is wrong', () => {
  const damage = {
    'no version': (b) => { delete b.schemaVersion; },
    'bad date': (b) => { b.exportedAt = 'yesterday'; },
    'missing store': (b) => { delete b.stores.exercises; },
    'store is not a list': (b) => { b.stores.exercises = {}; },
    'empty record': (b) => { b.stores.exercises[5] = null; },
    'no id': (b) => { delete b.stores.exercises[5].id; },
    'same id twice': (b) => { b.stores.exercises[5].id = b.stores.exercises[4].id; },
    'no name': (b) => { b.stores.exercises[5].name = ''; },
    'unknown level': (b) => { b.stores.exercises[5].level = 'easy'; },
    'unknown equipment': (b) => { b.stores.exercises[5].equipment = ['barbell']; },
    'unknown side': (b) => { b.stores.exercises[5].side = 'left'; },
    'steps are not text': (b) => { b.stores.exercises[5].instructions = [1]; },
    'bad record date': (b) => { b.stores.exercises[5].updatedAt = 'x'; },
    'bad deleted date': (b) => { b.stores.exercises[5].deletedAt = 5; },
    'unknown source': (b) => { b.stores.exercises[5].source = 'web'; },
    'missing workouts': (b) => { delete b.stores.workouts; },
    'workout without a name': (b) => { b.stores.workouts[0].name = ''; },
    'workout with a broken block': (b) => { b.stores.workouts[0].blocks[0].sets = 0; },
    'workout note is not text': (b) => { b.stores.workouts[0].note = null; },
    'missing sessions': (b) => { delete b.stores.sessions; },
    'session without a plan': (b) => { delete b.stores.sessions[0].plan; },
    'session with an empty plan': (b) => { b.stores.sessions[0].plan.blocks = []; },
    'session with broken results': (b) => { b.stores.sessions[0].results[0].entries[0].load = null; },
    'session with an unknown event': (b) => { b.stores.sessions[0].events[0].type = 'dance'; },
    'session with an impossible effort': (b) => { b.stores.sessions[0].effort = 11; },
    'missing rows': (b) => { delete b.stores.rows; },
    'row without a time': (b) => { b.stores.rows[0].durationSec = 0; },
    'row with an unknown piece': (b) => { b.stores.rows[0].pieceType = '3k'; },
    'row without its target': (b) => { b.stores.rows[0].targetSec = null; },
    'row with a distance as text': (b) => { b.stores.rows[0].distanceMeters = '250'; },
    'row with an impossible level': (b) => { b.stores.rows[0].resistance = 9; },
    'missing runs': (b) => { delete b.stores.runs; },
    'missing routes': (b) => { delete b.stores.routes; },
    'run without a distance': (b) => { b.stores.runs[0].distanceMeters = 0; },
    'run from an unknown source': (b) => { b.stores.runs[0].source = 'watch'; },
    'run without its bests': (b) => { delete b.stores.runs[0].bests; },
    'imported run without its GPS numbers': (b) => { b.stores.runs[0].gps = null; },
    'route of another run': (b) => { b.stores.routes[0].runId = 'x'; },
    'route with an impossible place': (b) => { b.stores.routes[0].segments[0][3][1] = 91; },
    'route without points': (b) => { b.stores.routes[0].segments = []; },
    'widget code that is an address': (b) => { b.stores.settings[0].widgetCode = 'https://example.com/a-place-to-send'; },
    'unknown rower unit': (b) => { b.stores.settings[0].rowUnit = 'yards'; },
    'unknown sound': (b) => { b.stores.settings[0].sound.mode = 'loud'; },
    'bad settings': (b) => { b.stores.settings[0].lastBackupAt = 5; },
    'foreign settings': (b) => { b.stores.settings[0].id = 'other'; },
  };
  for (const [name, change] of Object.entries(damage)) {
    assert.throws(() => readBackup(text(change)), (error) => error.code === 'damaged', name);
  }
});

test('merging adds what is missing and keeps the newer of two', () => {
  const newer = changeExercise(mine, { level: 'expert' }, DAY_3);
  const other = createExercise({ ...FIELDS, name: 'Other' }, 'id-2', DAY_2);
  const merge = (current, backup) => mergeBackup({ exercises: current }, { exercises: backup }).exercises;
  assert.deepEqual(merge([mine], [other, newer]), [other, newer]);
  assert.deepEqual(merge([newer], [mine]), []);
  assert.deepEqual(merge([mine], [mine]), []);
});

test('merging workouts keeps the newer of two', () => {
  const removed = deleteWorkout(workout, DAY_2);
  const merge = (current, backup) => mergeBackup({ workouts: current }, { workouts: backup }).workouts;
  assert.deepEqual(merge([], [workout]), [workout]);
  assert.deepEqual(merge([workout], [removed]), [removed]);
  assert.deepEqual(merge([removed], [workout]), []);
});

test('merging into a new phone keeps old edits, even if its library is newer', () => {
  const edited = changeExercise(starters[0], { level: 'expert' }, DAY_1);
  const removed = deleteExercise(starters[1], DAY_1);
  const fresh = planStarterUpdate([], STARTER_LIBRARY, '2027-06-01T00:00:00.000Z');
  assert.deepEqual(mergeBackup({ exercises: fresh }, { exercises: [edited, removed] }).exercises, [edited, removed]);
  assert.deepEqual(mergeBackup({ exercises: [edited, removed] }, { exercises: fresh.slice(0, 2) }).exercises, []);
});

test("merging leaves this phone's settings alone", () => {
  assert.deepEqual(mergeBackup({ settings: [settings] }, { settings: [{ ...settings, updatedAt: DAY_3 }] }).settings, []);
});

test('describes what a backup contains', () => {
  const list = [mine, changeExercise(starters[0], { level: 'expert' }, DAY_1), deleteExercise(starters[1], DAY_1), starters[2]];
  assert.deepEqual(describeBackup({ exercises: list, workouts: [workout, deleteWorkout(workout, DAY_2)], sessions: [session], rows: [row], runs: [run] }), {
    exercises: 3, mine: 1, edited: 1, deleted: 1, workouts: 1, sessions: 1, rows: 1, runs: 1,
  });
});

test('names the file by the local date', () => {
  assert.equal(backupFileName(new Date(2026, 0, 5, 23, 30)), 'workout-backup-2026-01-05.json');
});

test('a backup is due after 7 days with something unsaved', () => {
  const due = (changes, day) => isBackupDue({ ...settings, ...changes }, `2027-01-${day}T10:00:00.000Z`);
  const january = (day) => `2027-01-${day}T10:00:00.000Z`;
  const first = { firstChangeAt: january('01'), lastChangeAt: january('01') };
  assert.equal(isBackupDue(undefined, DAY_1), false);
  assert.equal(due({ firstChangeAt: null, lastChangeAt: null }, '30'), false);
  assert.equal(due(first, '08'), false);
  assert.equal(due(first, '09'), true);
  assert.equal(due({ ...first, lastBackupAt: january('02') }, '20'), false);
  assert.equal(due({ ...first, lastBackupAt: january('02'), lastChangeAt: january('03') }, '08'), false);
  assert.equal(due({ ...first, lastBackupAt: january('02'), lastChangeAt: january('03') }, '10'), true);
});
