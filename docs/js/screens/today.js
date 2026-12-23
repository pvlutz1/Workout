import { isBackupDue } from '../core/backup.js';
import { findExercises } from '../core/library.js';
import { formatMiles } from '../core/format.js';
import { lastDone, sortSessions, thisWeek } from '../core/results.js';
import { estimateSec, formatEstimate, isReady, sortWorkouts } from '../core/workout.js';
import { openModeMessage } from '../core/open-mode.js';
import { make } from '../dom.js';
import { icon } from '../icons.js';
import { title } from './parts.js';
import { importButton } from './run-import.js';
import { countRuns, thisWeekOf } from './runs.js';
import { sessionRows } from './sessions.js';
import { startWorkout, unfinishedBanner } from './start-workout.js';
import { newWorkoutText } from './workouts.js';

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

const SHOWN = 3;

export const todayScreen = (store, drafts, live) => async () => {
  const workouts = sortWorkouts(await store.readWorkouts());
  const saved = workouts.length;
  const sessions = sortSessions(await store.readSessions());
  const done = lastDone(sessions);
  // Last used first, then the ones never used, newest first.
  const toStart = workouts.filter(isReady)
    .sort((a, b) => (done.get(b.id) ?? '').localeCompare(done.get(a.id) ?? '')).slice(0, SHOWN);
  const now = { startedAt: new Date().toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  const week = thisWeek(sessions, now);
  const rowWeek = thisWeek(await store.readRows(), now);
  const runs = await store.readRuns();
  const runWeek = thisWeekOf(runs);
  const unfinished = make('div');
  const problem = make('div');
  if (await live.open()) {
    unfinished.replaceChildren(unfinishedBanner(store, live, () => unfinished.replaceChildren()));
  }
  let busy = false;
  const start = (workout) => {
    if (busy) return;
    busy = true;
    startWorkout(store, live, problem, { workout, workoutId: workout.id, isSaved: true }).finally(() => { busy = false; });
  };
  // One filled button to a card: the workout used last.
  const startRow = (workout, index) => make('li', { class: 'row-with-button' },
    make('span', {},
      make('span', { class: 'row-name' }, workout.name),
      make('span', { class: 'row-detail' }, formatEstimate(estimateSec(workout)))),
    make('button', {
      type: 'button', class: index === 0 ? 'small-button main' : 'small-button', 'aria-label': `Start ${workout.name}`, onclick: () => start(workout),
    }, 'Start'));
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
      unfinished,
      make('section', {},
        make('h2', {}, toStart.length > 0 ? 'Start a workout' : 'Workouts'),
        problem,
        toStart.length > 0
          ? make('ul', { class: 'rows' }, toStart.map(startRow))
          : make('p', {}, saved === 0 ? 'Build a workout and save it to use again.' : `${saved} saved workout${saved === 1 ? '' : 's'}.`),
        make('a', { class: toStart.length > 0 ? 'button secondary' : 'button', href: '#workouts/new' }, newWorkoutText(drafts)),
        saved > 0 ? make('a', { class: 'button secondary', href: '#workouts' }, 'See saved workouts') : null),
      sessions.length > 0 ? make('section', {},
        make('h2', {}, 'Finished workouts'),
        make('p', {}, week.count === 0
          ? 'None yet this week.'
          : `This week: ${week.count} workout${week.count === 1 ? '' : 's'}, ${Math.round(week.seconds / 60)} min.`),
        sessionRows(sessions.slice(0, SHOWN)),
        sessions.length > SHOWN ? make('a', { class: 'button secondary', href: '#history?type=workout' }, 'See all') : null) : null,
      make('section', {},
        make('h2', {}, 'Rowing'),
        make('p', {}, rowWeek.count === 0
          ? 'Time a piece and track your bests.'
          : `This week: ${rowWeek.count} row${rowWeek.count === 1 ? '' : 's'}, ${Math.round(rowWeek.seconds / 60)} min.`),
        make('a', { class: 'button secondary', href: '#row' }, 'Row')),
      make('section', {},
        make('h2', {}, 'Running'),
        make('p', {}, runWeek.runs.length === 0
          ? 'Bring in runs from your watch and track your bests.'
          : `This week: ${countRuns(runWeek.runs.length)}, ${formatMiles(runWeek.meters)}.`),
        importButton('button secondary'),
        make('a', { class: 'button secondary', href: '#runs/new' }, 'Add a run by hand'),
        runs.length > 0 ? make('a', { class: 'button secondary', href: '#runs' }, 'See runs and bests') : null),
      make('section', {},
        make('h2', {}, 'Exercise library'),
        make('p', {}, `${exercises.length} movements to browse, change and add to.`),
        make('a', { class: 'button secondary', href: '#library' }, 'Open the library'))),
  };
};
