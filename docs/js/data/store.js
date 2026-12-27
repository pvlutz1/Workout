// Everything the screens save or load goes through here.
import { makeBackup, mergeBackup } from '../core/backup.js';
import {
  changeExercise, createExercise, deleteExercise, planStarterUpdate, restoreExercise,
} from '../core/library.js';
import { ACTIVE_ID, ACTIVE_STORE, ROUTE_STORE, SETTINGS_ID, START_SOUND } from '../core/data-format.js';
import { correctSession } from '../core/results.js';
import { correctRow } from '../core/rowing.js';
import {
  correctRun, createImportedRun, createManualRun, findDuplicate, findSameByHand,
} from '../core/runs.js';
import {
  changeWorkout, copyName, createWorkout, deleteWorkout, restoreWorkout,
} from '../core/workout.js';
import { STARTER_DATE, STARTER_LIBRARY } from './starter-library.js';

const newSettings = (now) => ({
  id: SETTINGS_ID, createdAt: now, updatedAt: now, firstChangeAt: null, lastChangeAt: null, lastBackupAt: null,
  sound: START_SOUND, rowUnit: null, widgetCode: null,
});

export function createStore({
  database,
  now = () => new Date().toISOString(),
  newId = () => crypto.randomUUID(),
  onChange = () => {}, // called after every saved change
}) {
  const starterUpdate = (exercises) => planStarterUpdate(exercises, STARTER_LIBRARY, STARTER_DATE);
  const settingsIn = (data) => data.settings[0] ?? newSettings(now());

  // Saves records together with the time of the change, which decides when a
  // backup is due.
  async function saveChange(data, records, options) {
    const settings = settingsIn(data);
    const time = now();
    await database.save({
      ...records,
      settings: [{ ...settings, firstChangeAt: settings.firstChangeAt ?? time, lastChangeAt: time, updatedAt: time }],
    }, options);
    onChange();
  }

  // change gets the saved record, if any, and every record of its store.
  const saveIn = (name) => async (id, change) => {
    const data = await database.readAll();
    const saved = change(data[name].find((record) => record.id === id), data[name]);
    await saveChange(data, { [name]: [saved] });
    return saved;
  };
  const saveExercise = saveIn('exercises');
  const saveWorkout = saveIn('workouts');

  return {
    // Adds new starting exercises. Call once, before anything else.
    async start() {
      const { exercises } = await database.readAll();
      const updates = starterUpdate(exercises);
      if (updates.length > 0) await database.save({ exercises: updates });
    },

    readExercises: async () => (await database.readAll()).exercises,
    readSettings: async () => settingsIn(await database.readAll()),

    addExercise: (fields) => saveExercise(null, () => createExercise(fields, newId(), now())),
    changeExercise: (id, fields) => saveExercise(id, (exercise) => changeExercise(exercise, fields, now())),
    deleteExercise: (id) => saveExercise(id, (exercise) => deleteExercise(exercise, now())),
    restoreExercise: (id) => saveExercise(id, (exercise) => restoreExercise(exercise, now())),

    readWorkouts: async () => (await database.readAll()).workouts,
    addWorkout: (workout) => saveWorkout(null, () => createWorkout(workout, newId(), now())),
    changeWorkout: (id, workout) => saveWorkout(id, (saved) => changeWorkout(saved, workout, now())),
    duplicateWorkout: (id) => saveWorkout(id, (saved, all) =>
      createWorkout({ ...saved, name: copyName(saved.name, all) }, newId(), now())),
    deleteWorkout: (id) => saveWorkout(id, (saved) => deleteWorkout(saved, now())),
    restoreWorkout: (id) => saveWorkout(id, (saved) => restoreWorkout(saved, now())),

    readSessions: async () => (await database.readAll()).sessions,

    correctSession: (id, review) => saveIn('sessions')(id, (session) => correctSession(session, review, now())),
    deleteSession: async (id) => saveChange(await database.readAll(), {}, { remove: { sessions: [id] } }),

    // Everything that was done, for the widget.
    async readFinished() {
      const { sessions, rows, runs } = await database.readAll();
      return { sessions, rows, runs };
    },

    readRows: async () => (await database.readAll()).rows,
    correctRow: (id, review) => saveIn('rows')(id, (row) => correctRow(row, review, now())),
    deleteRow: async (id) => saveChange(await database.readAll(), {}, { remove: { rows: [id] } }),

    readRuns: async () => (await database.readAll()).runs,
    // The segments of a run's route, or null for a run without one.
    readRoute: async (id) => (await database.readRoute(id))?.segments ?? null,
    // Saves a run read from a file, unless it is here already. Returns either
    // { duplicate } or { run, byHand }, where byHand is a run typed in for the
    // same day that is probably the same one.
    async addImportedRun(measured, timeZone) {
      const data = await database.readAll();
      const { run, route } = createImportedRun(measured, timeZone, newId(), now());
      const duplicate = findDuplicate(run, data.runs);
      if (duplicate) return { duplicate };
      await saveChange(data, { runs: [run], [ROUTE_STORE]: [route] });
      return { run, byHand: findSameByHand(run, data.runs) };
    },
    addManualRun: (fields) => saveIn('runs')(null, () => createManualRun(fields, newId(), now())),
    async correctRun(id, numbers) {
      const route = await this.readRoute(id);
      return saveIn('runs')(id, (run) => correctRun(run, route, numbers, now()));
    },
    // Removes the run typed in by hand and gives its note to the imported one.
    async replaceByHand(byHandId, id) {
      const data = await database.readAll();
      const find = (wanted) => data.runs.find((run) => run.id === wanted);
      const [byHand, run] = [find(byHandId), find(id)];
      if (!byHand || !run) return;
      const note = [run.note, byHand.note].filter(Boolean).join('\n');
      await saveChange(data, { runs: [{ ...run, note, updatedAt: now() }] }, { remove: { runs: [byHandId] } });
    },
    deleteRun: async (id) => saveChange(await database.readAll(), {}, { remove: { runs: [id], [ROUTE_STORE]: [id] } }),

    // The unfinished workout or row. It isn't part of backups, so saving it doesn't
    // count as a change.
    readActive: async () => (await database.readAll())[ACTIVE_STORE][0] ?? null,
    saveActive: (active) => database.save({ [ACTIVE_STORE]: [active] }),
    dropActive: () => database.save({}, { remove: { [ACTIVE_STORE]: [ACTIVE_ID] } }),
    // Adds the finished record and clears the unfinished one in one step, so
    // neither can be lost or doubled. makeRecord gets an id and the time.
    async finishActive(makeRecord, name = 'sessions') {
      const record = makeRecord(newId(), now());
      await saveChange(await database.readAll(), { [name]: [record] }, { remove: { [ACTIVE_STORE]: [ACTIVE_ID] } });
      return record;
    },

    async changeSound(sound) {
      const settings = settingsIn(await database.readAll());
      await database.save({ settings: [{ ...settings, sound: { ...settings.sound, ...sound }, updatedAt: now() }] });
    },

    async changeRowUnit(rowUnit) {
      const settings = settingsIn(await database.readAll());
      await database.save({ settings: [{ ...settings, rowUnit, updatedAt: now() }] });
    },

    async changeWidgetCode(widgetCode) {
      const settings = settingsIn(await database.readAll());
      await database.save({ settings: [{ ...settings, widgetCode, updatedAt: now() }] });
    },

    makeBackup: async () => makeBackup(await database.readAll({ withRoutes: true }), now()),

    async noteBackup(exportedAt) {
      const settings = settingsIn(await database.readAll());
      await database.save({ settings: [{ ...settings, lastBackupAt: exportedAt, updatedAt: now() }] });
    },

    // Returns how many records were added or updated.
    async mergeWith(backup) {
      const data = await database.readAll({ withRoutes: true });
      const { settings, ...records } = mergeBackup(data, backup.stores);
      const changed = Object.entries(records).filter(([, list]) => list.length > 0);
      if (changed.length > 0) await saveChange(data, records);
      // A route is part of its run, so it isn't counted.
      return changed.reduce((total, [name, list]) => total + (name === ROUTE_STORE ? 0 : list.length), 0);
    },

    async replaceWith({ stores, exportedAt }) {
      await database.save({
        ...stores,
        exercises: [...stores.exercises, ...starterUpdate(stores.exercises)],
        settings: [{ ...settingsIn(stores), lastBackupAt: exportedAt }],
      }, { replace: true });
    },
  };
}
