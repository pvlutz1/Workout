// Making, checking and merging backup files (SPEC.md section 10).
import { EQUIPMENT, isUntouched, LEVELS, SIDES } from './library.js';
import { SCHEMA_VERSION, SETTINGS_ID, SOUND_MODES, START_SOUND, STORES, VOLUMES } from './data-format.js';
import { areEvents, areResults, isDuration, isEffort, isPlan } from './results.js';
import { isRoute } from './route.js';
import { isRowUnit, ROW_FIELDS } from './rowing.js';
import { RUN_FIELDS } from './runs.js';
import { isWidgetCodeOrNull } from './widget.js';
import { areBlocks } from './workout.js';

const FORMAT = 'workout-site-backup';
const REMIND_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export class BackupError extends Error {
  constructor(code) {
    super(code);
    this.code = code; // 'damaged' or 'newer'
  }
}

export function makeBackup(data, now) {
  return {
    format: FORMAT,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now,
    stores: Object.fromEntries(STORES.map((store) => [store, data[store]])),
  };
}

export function backupFileName(date) {
  const two = (number) => String(number).padStart(2, '0');
  return `workout-backup-${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}.json`;
}

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isTime = (value) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(value) && !Number.isNaN(Date.parse(value));
const isTimeOrNull = (value) => value === null || isTime(value);
const isListOf = (check) => (value) => Array.isArray(value) && value.every(check);
const isOneOf = (options) => (value) => options.some((option) => option.value === value);

const RECORD_FIELDS = { id: isText, createdAt: isTime, updatedAt: isTime };
const STORE_FIELDS = {
  exercises: {
    name: isText,
    level: isOneOf(LEVELS),
    equipment: isListOf(isOneOf(EQUIPMENT)),
    muscles: isListOf(isText),
    instructions: isListOf(isText),
    side: isOneOf(SIDES),
    source: (value) => value === 'starter' || value === 'mine',
    starterId: (value) => value === null || isText(value),
    editedByMe: (value) => typeof value === 'boolean',
    deletedAt: isTimeOrNull,
  },
  workouts: {
    name: isText,
    note: (value) => typeof value === 'string',
    blocks: areBlocks,
    deletedAt: isTimeOrNull,
  },
  sessions: {
    workoutId: (value) => value === null || isText(value),
    workoutName: (value) => typeof value === 'string',
    startedAt: isTime,
    timeZone: isText,
    durationSec: isDuration,
    status: (value) => value === 'complete' || value === 'partial',
    plan: isPlan,
    events: areEvents,
    results: (value, { plan }) => isPlan(plan) && areResults(plan, value),
    effort: isEffort,
    note: (value) => typeof value === 'string',
  },
  rows: { startedAt: isTime, timeZone: isText, ...ROW_FIELDS },
  runs: { startedAt: isTime, timeZone: isText, ...RUN_FIELDS },
  routes: { runId: (value, { id }) => value === id, segments: isRoute },
  settings: {
    id: (value) => value === SETTINGS_ID,
    firstChangeAt: isTimeOrNull,
    lastChangeAt: isTimeOrNull,
    lastBackupAt: isTimeOrNull,
    sound: (value) => isObject(value) && SOUND_MODES.includes(value.mode) && VOLUMES.includes(value.volume),
    rowUnit: isRowUnit,
    widgetCode: isWidgetCodeOrNull,
  },
};

// One step per schema version: UPGRADES[0] turns the stores of a version 1
// backup into version 2, and so on.
const withSetting = (settings, added) => (Array.isArray(settings)
  ? settings.map((record) => (isObject(record) ? { ...added, ...record } : record))
  : settings);
const UPGRADES = [
  (stores) => ({ ...stores, workouts: [] }),
  (stores) => ({ ...stores, sessions: [], settings: withSetting(stores.settings, { sound: START_SOUND }) }),
  (stores) => ({ ...stores, rows: [], settings: withSetting(stores.settings, { rowUnit: null }) }),
  (stores) => ({ ...stores, runs: [], routes: [] }),
  // 'always' was the start setting before it turned out to stop music.
  (stores) => ({
    ...stores,
    settings: Array.isArray(stores.settings)
      ? stores.settings.map((record) => (isObject(record?.sound) ? { ...record, sound: { ...record.sound, mode: START_SOUND.mode } } : record))
      : stores.settings,
  }),
  (stores) => ({ ...stores, settings: withSetting(stores.settings, { widgetCode: null }) }),
  // Codes of version 1.2.0 were for a service that turned out to refuse websites.
  (stores) => ({
    ...stores,
    settings: Array.isArray(stores.settings)
      ? stores.settings.map((record) => (isObject(record) ? { ...record, widgetCode: null } : record))
      : stores.settings,
  }),
];

function isGoodStore(store, records) {
  const fields = Object.entries({ ...RECORD_FIELDS, ...STORE_FIELDS[store] });
  return Array.isArray(records) &&
    records.every((record) => isObject(record) && fields.every(([name, check]) => check(record[name], record))) &&
    new Set(records.map((record) => record.id)).size === records.length;
}

// Checks the whole file before anything is saved.
export function readBackup(text) {
  let backup;
  try {
    backup = JSON.parse(text);
  } catch {
    throw new BackupError('damaged');
  }
  if (!isObject(backup) || backup.format !== FORMAT || !Number.isInteger(backup.schemaVersion) || backup.schemaVersion < 1) {
    throw new BackupError('damaged');
  }
  if (backup.schemaVersion > SCHEMA_VERSION) throw new BackupError('newer');
  const { exportedAt } = backup;
  if (!isTime(exportedAt) || !isObject(backup.stores)) throw new BackupError('damaged');
  const stores = UPGRADES.slice(backup.schemaVersion - 1).reduce((data, upgrade) => upgrade(data), backup.stores);
  if (!STORES.every((store) => isGoodStore(store, stores[store]))) {
    throw new BackupError('damaged');
  }
  return { ...backup, schemaVersion: SCHEMA_VERSION, stores };
}

function isNewer(record, current) {
  // A starting exercise nobody touched never beats one the owner changed,
  // or a new phone would hide edits held in an older backup.
  const untouched = isUntouched(record);
  if (untouched !== isUntouched(current)) return !untouched;
  return record.updatedAt > current.updatedAt;
}

// The records from the backup that should be saved, by store.
export function mergeBackup(data, backupData) {
  const changes = {};
  for (const [store, records] of Object.entries(backupData)) {
    const saved = new Map((data[store] ?? []).map((record) => [record.id, record]));
    changes[store] = records.filter((record) => {
      const current = saved.get(record.id);
      return !current || (store !== 'settings' && isNewer(record, current));
    });
  }
  return changes;
}

export function describeBackup({ exercises, workouts, sessions, rows, runs }) {
  const kept = exercises.filter((exercise) => exercise.deletedAt === null);
  const mine = kept.filter((exercise) => exercise.source === 'mine').length;
  return {
    exercises: kept.length,
    mine,
    edited: kept.filter((exercise) => exercise.source === 'starter' && exercise.editedByMe).length,
    deleted: exercises.length - kept.length,
    workouts: workouts.filter((workout) => workout.deletedAt === null).length,
    sessions: sessions.length,
    rows: rows.length,
    runs: runs.length,
  };
}

export function isBackupDue(settings, now) {
  if (!settings?.lastChangeAt) return false;
  const { firstChangeAt, lastChangeAt, lastBackupAt } = settings;
  if (lastBackupAt && lastChangeAt <= lastBackupAt) return false;
  return Date.parse(now) - Date.parse(lastBackupAt ?? firstChangeAt) > REMIND_AFTER_MS;
}
