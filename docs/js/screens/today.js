import { isBackupDue } from '../core/backup.js';
import { findExercises } from '../core/library.js';
import { openModeMessage } from '../core/open-mode.js';
import { make } from '../dom.js';
import { title } from './parts.js';

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

export const todayScreen = (store) => async () => {
  const exercises = findExercises(await store.readExercises(), {});
  const openMode = openModeMessage(isStandalone());
  const backupDue = isBackupDue(await store.readSettings(), new Date().toISOString());
  return {
    content: make('div', {},
      make('header', { class: 'title-row' },
        title('Today'),
        make('a', { class: 'gear', href: '#settings', 'aria-label': 'Settings' }, '⚙\uFE0E')),
      openMode ? make('p', { class: 'banner' }, openMode) : null,
      backupDue ? make('p', { class: 'banner' },
        'Your latest changes aren\'t in a backup. ',
        make('a', { href: '#settings' }, 'Back up now')) : null,
      make('section', {},
        make('h2', {}, 'Exercise library'),
        make('p', {}, `${exercises.length} movements to browse, change and add to.`),
        make('a', { class: 'button', href: '#library' }, 'Open the library')),
      make('p', { class: 'muted' }, 'Workouts, rowing and runs come in later versions.')),
  };
};
