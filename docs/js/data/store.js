// Everything the screens save or load goes through here.
import { makeBackup, mergeBackup } from '../core/backup.js';
import {
  changeExercise, createExercise, deleteExercise, planStarterUpdate, restoreExercise,
} from '../core/library.js';
import { SETTINGS_ID } from '../core/schema.js';
import { STARTER_DATE, STARTER_LIBRARY } from './starter-library.js';

const newSettings = (now) => ({
  id: SETTINGS_ID, createdAt: now, updatedAt: now, firstChangeAt: null, lastChangeAt: null, lastBackupAt: null,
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
  async function saveChange(data, records) {
    const settings = settingsIn(data);
    const time = now();
    await database.save({
      ...records,
      settings: [{ ...settings, firstChangeAt: settings.firstChangeAt ?? time, lastChangeAt: time, updatedAt: time }],
    });
  }

  async function saveExercise(id, change) {
    const data = await database.readAll();
    const saved = change(data.exercises.find((exercise) => exercise.id === id));
    await saveChange(data, { exercises: [saved] });
    return saved;
  }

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
