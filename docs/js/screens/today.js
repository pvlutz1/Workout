import { isBackupDue } from '../core/backup.js';
import { findExercises } from '../core/library.js';
import { sortWorkouts } from '../core/workout.js';
import { openModeMessage } from '../core/open-mode.js';
import { make } from '../dom.js';
import { icon } from '../icons.js';
import { title } from './parts.js';
import { newWorkoutText } from './workouts.js';

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

export const todayScreen = (store, drafts) => async () => {
  const saved = sortWorkouts(await store.readWorkouts()).length;
  const exercises = findExercises(await store.readExercises(), {});
  const openMode = openModeMessage(isStandalone());
  const backupDue = isBackupDue(await store.readSettings(), new Date().toISOString());
  return {
    content: make('div', {},
      make('header', { class: 'title-row' },
        title('Today'),
        make('a', { class: 'gear', href: '#settings', 'aria-label': 'Settings' }, icon('gear'))),
      openMode ? make('p', { class: 'banner' }, openMode) : null,
      backupDue ? make('p', { class: 'banner' },
        'Your latest changes aren\'t in a backup. ',
        make('a', { href: '#settings' }, 'Back up now')) : null,
      make('section', {},
        make('h2', {}, 'Workouts'),
        make('p', {}, saved === 0 ? 'Build a workout and save it to use again.' : `${saved} saved workout${saved === 1 ? '' : 's'}.`),
        make('a', { class: 'button', href: '#workouts/new' }, newWorkoutText(drafts)),
        saved > 0 ? make('a', { class: 'button secondary', href: '#workouts' }, 'See saved workouts') : null),
      make('section', {},
        make('h2', {}, 'Exercise library'),
        make('p', {}, `${exercises.length} movements to browse, change and add to.`),
        make('a', { class: 'button secondary', href: '#library' }, 'Open the library')),
      make('p', { class: 'muted' }, 'The workout timer, rowing and runs come in later versions.')),
  };
};
