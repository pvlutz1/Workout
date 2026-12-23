// The version of the saved data, and every store that a backup must hold.
// Changing either needs an upgrade step in js/data/database.js, a test, and a
// step that upgrades older backups in backup.js (SPEC.md section 10).
export const SCHEMA_VERSION = 3;
export const STORES = ['exercises', 'workouts', 'sessions', 'settings'];
// The unfinished workout, which stays on this device and out of backups.
export const ACTIVE_STORE = 'active';
export const ACTIVE_ID = 'active';
export const SETTINGS_ID = 'settings';
export const SOUND_MODES = ['always', 'unlessSilent'];
export const VOLUMES = ['low', 'medium', 'high'];
export const START_SOUND = { mode: 'always', volume: 'high' };
