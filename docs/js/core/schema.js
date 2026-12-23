// The version of the saved data, and every store that a backup must hold.
// Changing either needs an upgrade step in js/data/database.js, a test, and a
// step that upgrades older backups (SPEC.md section 10).
export const SCHEMA_VERSION = 1;
export const STORES = ['exercises', 'settings'];
export const SETTINGS_ID = 'settings';
