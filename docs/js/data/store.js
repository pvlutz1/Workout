// Everything the screens save or load goes through here.
import { makeBackup, mergeBackup } from '../core/backup.js';
import {
  changeExercise, createExercise, deleteExercise, planStarterUpdate, restoreExercise,
} from '../core/library.js';
import { ACTIVE_ID, ACTIVE_STORE, SETTINGS_ID, START_SOUND } from '../core/data-format.js';
import {
  changeWorkout, copyName, createWorkout, deleteWorkout, restoreWorkout,
} from '../core/workout.js';
import { STARTER_DATE, STARTER_LIBRARY } from './starter-library.js';

const newSettings = (now) => ({
  id: SETTINGS_ID, createdAt: now, updatedAt: now, firstChangeAt: null, lastChangeAt: null, lastBackupAt: null,
  sound: START_SOUND, rowUnit: null,
});

export function createStore({
  database,
  now = () => new Date().toISOString(),
  newId = () => crypto.randomUUID(),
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

    readRows: async () => (await database.readAll()).rows,
    deleteRow: async (id) => saveChange(await database.readAll(), {}, { remove: { rows: [id] } }),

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

    makeBackup: async () => makeBackup(await database.readAll(), now()),

    async noteBackup(exportedAt) {
      const settings = settingsIn(await database.readAll());
      await database.save({ settings: [{ ...settings, lastBackupAt: exportedAt, updatedAt: now() }] });
    },

    // Returns how many records were added or updated.
    async mergeWith(backup) {
      const data = await database.readAll();
      const { settings, ...records } = mergeBackup(data, backup.stores);
      const count = Object.values(records).reduce((total, list) => total + list.length, 0);
      if (count > 0) await saveChange(data, records);
      return count;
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
