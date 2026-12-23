import { BackupError, describeBackup, readBackup } from '../core/backup.js';
import { findExercises } from '../core/library.js';
import { sortWorkouts } from '../core/workout.js';
import { button, make } from '../dom.js';
import { VERSION } from '../version.js';
import { exportBackup } from './export-backup.js';
import { backButton, title, trySave } from './parts.js';

const PROBLEMS = {
  damaged: "This isn't a workout backup, or it is damaged. Nothing was changed.",
  newer: 'This backup was made by a newer version of the site. Close the site, open it again so it updates, then try once more. Nothing was changed.',
  unreadable: "The file couldn't be opened. If it is in iCloud Drive, open it once in the Files app, then try again. Nothing was changed.",
};

const showDate = (iso) => new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

async function readFile(file) {
  // Check the start first, so choosing a long video doesn't fill the memory.
  if (!(await file.slice(0, 1).text()).startsWith('{')) throw new BackupError('damaged');
  return readBackup(await file.text());
}

function contents({ exercises, mine, edited, deleted, workouts }) {
  return `${exercises} exercises in the library, ${mine} added by you and ${edited} changed by you. ${deleted} deleted. ${workouts} saved workout${workouts === 1 ? '' : 's'}.`;
}

function backupSection(store, settings, refresh) {
  const lastBackup = make('p', { class: 'muted' });
  const message = make('p', { role: 'status' });
  const panel = make('div');
  const input = make('input', { id: 'backup-file', class: 'visually-hidden', type: 'file' });

  const showLastBackup = ({ lastBackupAt }) => {
    lastBackup.textContent = lastBackupAt ? `Last backup: ${showDate(lastBackupAt)}` : 'No backup yet.';
  };
  showLastBackup(settings);

  async function runExport() {
    message.textContent = '';
    const result = await exportBackup(store);
    message.textContent = result.message;
    if (result.done) showLastBackup(await store.readSettings());
  }

  const close = () => panel.replaceChildren();
  const cancel = () => {
    close();
    message.textContent = 'Import canceled. Nothing was changed.';
  };
  async function finish(save, describe) {
    let result;
    const place = make('div');
    panel.replaceChildren(place);
    const complete = async () => {
      result = await save();
      close();
      await refresh();
      message.textContent = describe(result);
      showLastBackup(await store.readSettings());
    };
    await trySave(store, place, complete);
  }

  function confirmReplace(backup) {
    panel.replaceChildren(make('div', { class: 'problem', role: 'group', 'aria-label': 'Replace everything' },
      make('p', {}, `This removes everything saved here and puts the backup from ${showDate(backup.exportedAt)} in its place. You can't undo it.`),
      button('Export what is here first', runExport, 'button secondary'),
      button('Replace everything', () => finish(
        () => store.replaceWith(backup),
        () => 'Done. Everything now matches the backup.',
      ), 'button danger'),
      button('Cancel', cancel, 'button secondary')));
  }

  function offerImport(backup) {
    panel.replaceChildren(make('div', { class: 'panel', role: 'group', 'aria-label': 'Import' },
      make('h3', {}, `Backup from ${showDate(backup.exportedAt)}`),
      make('p', {}, contents(describeBackup(backup.stores))),
      button('Merge', () => finish(
        () => store.mergeWith(backup),
        (count) => (count === 0 ? 'Nothing to add. Everything in the backup is already here.' : `Done. Added or updated ${count}.`),
      )),
      make('p', { class: 'muted' }, 'Adds what is missing. Where both have the same exercise or workout, the newer one stays.'),
      button('Replace everything', () => confirmReplace(backup), 'button secondary'),
      make('p', { class: 'muted' }, 'Removes what is here first. Asks you once more.'),
      button('Cancel', cancel, 'button secondary')));
  }

  let latest = null;
  input.addEventListener('change', async () => {
    const [file] = input.files;
    if (!file) return;
    latest = file;
    close();
    message.textContent = `Reading ${file.name}…`;
    try {
      const backup = await readFile(file);
      if (latest !== file) return;
      message.textContent = '';
      offerImport(backup);
    } catch (error) {
      if (latest !== file) return;
      message.textContent = PROBLEMS[error instanceof BackupError ? error.code : 'unreadable'];
    } finally {
      if (latest === file) input.value = ''; // lets the same file be chosen again
    }
  });

  return make('section', { 'aria-labelledby': 'backup-heading' },
    make('h2', { id: 'backup-heading' }, 'Backup'),
    make('p', {}, 'Everything is saved only on this device. A backup file keeps it safe if the icon or the phone is lost.'),
    lastBackup,
    button('Export backup', runExport),
    make('label', { class: 'button secondary', for: 'backup-file' }, 'Import backup'),
    input,
    message,
    panel);
}

async function storageNote() {
  const isKept = await navigator.storage?.persisted?.().catch(() => false);
  return isKept
    ? 'This browser has agreed not to clear your data by itself.'
    : 'This browser may clear your data if the site is unused for a long time or space runs out. Keep a recent backup.';
}

export const settingsScreen = (store) => async () => {
  const deletedExercises = make('div');
  const deletedWorkouts = make('div');

  async function showDeleted() {
    showList(deletedExercises, findExercises(await store.readExercises(), { deleted: true }), store.restoreExercise);
    showList(deletedWorkouts, sortWorkouts(await store.readWorkouts(), { deleted: true }), store.restoreWorkout);
  }

  function showList(place, deleted, restore) {
    if (deleted.length === 0) {
      place.replaceChildren(make('p', { class: 'muted' }, 'Nothing is deleted.'));
      return;
    }
    const problem = make('div');
    place.replaceChildren(problem, make('ul', { class: 'rows' }, deleted.map(({ id, name }) => make('li', { class: 'row-with-button' },
      make('span', { class: 'row-name' }, name),
      make('button', {
        type: 'button', class: 'small-button', 'aria-label': `Restore ${name}`,
        onclick: () => trySave(store, problem, async () => {
          await restore(id);
          await showDeleted();
        }),
      }, 'Restore')))));
  }
  await showDeleted();

  return {
    content: make('div', {},
      backButton('Today', 'today'),
      title('Settings'),
      backupSection(store, await store.readSettings(), showDeleted),
      make('section', {}, make('h2', {}, 'Saved data'), make('p', {}, await storageNote())),
      make('section', {}, make('h2', {}, 'Deleted exercises'), deletedExercises),
      make('section', {}, make('h2', {}, 'Deleted workouts'), deletedWorkouts),
      make('section', {},
        make('h2', {}, 'Tests'),
        make('p', {}, 'Check the screen, the beeps and reading a run file. These save nothing.'),
        make('a', { class: 'button secondary', href: '#settings/tests' }, 'Open the tests')),
      make('p', { class: 'muted' }, `Version ${VERSION}`)),
  };
};
