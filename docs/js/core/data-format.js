// The version of the saved data, and every store that a backup must hold.
// Changing either needs an upgrade step in js/data/database.js, a test, and a
// step that upgrades older backups in backup.js (SPEC.md section 10).
export const SCHEMA_VERSION = 6;
export const STORES = ['exercises', 'workouts', 'sessions', 'rows', 'runs', 'routes', 'settings'];
// Routes are large, so they are only read when they are needed.
export const ROUTE_STORE = 'routes';
// The unfinished workout or row, which stays on this device and out of backups.
export const ACTIVE_STORE = 'active';
export const ACTIVE_ID = 'active';
export const SETTINGS_ID = 'settings';
export const SOUND_MODES = ['always', 'unlessSilent'];
export const VOLUMES = ['low', 'medium', 'high'];
// How the rower's monitor shows distance. Null until the owner has said it.
export const ROW_UNITS = ['m', 'km', 'mi'];
export const START_SOUND = { mode: 'unlessSilent', volume: 'high' };
