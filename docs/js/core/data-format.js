// The version of the saved data, and every store that a backup must hold.
// Changing either needs an upgrade step in js/data/database.js, a test, and a
// step that upgrades older backups in backup.js (SPEC.md section 10).
export const SCHEMA_VERSION = 2;
export const STORES = ['exercises', 'workouts', 'settings'];
export const SETTINGS_ID = 'settings';
