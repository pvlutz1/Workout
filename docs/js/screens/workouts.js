import { estimateSec, formatEstimate, isReady, itemName, sortWorkouts } from '../core/workout.js';
import { lastDone } from '../core/results.js';
import { button, make } from '../dom.js';
import { icon } from '../icons.js';
import { title, trySave, undoNotice } from './parts.js';
import { showDay } from './sessions.js';
import { startWorkout } from './start-workout.js';

const named = (text, label, element) => {
  element.setAttribute('aria-label', `${text} ${label}`);
  return element;
};

export const newWorkoutText = (drafts) => (drafts.read(null) ? 'Continue new workout' : 'New workout');

export const workoutsScreen = (store, drafts, live) => async () => {
  const exercises = await store.readExercises();
  const done = lastDone(await store.readSessions());
  const list = make('div');
  const newLink = make('div');
  const notice = make('div');

  let busy = false; // a second tap would make a second copy
  async function run(action) {
    if (busy) return;
    busy = true;
    await trySave(store, notice, action);
    busy = false;
  }

  const duplicate = (workout) => run(async () => {
    const copy = await store.duplicateWorkout(workout.id);
    await show();
    notice.replaceChildren(make('p', { class: 'banner', role: 'status' }, `Made “${copy.name}”.`));
  });
  const remove = (workout) => run(async () => {
    await store.deleteWorkout(workout.id);
    drafts.drop(workout);
    await show();
    undoNotice(store, notice, `Deleted ${workout.name}.`, async () => {
      await store.restoreWorkout(workout.id);
      await show();
    });
  });

  // Not through run(): the sound needs the tap itself.
  const start = (workout) => {
    if (busy) return;
    busy = true;
    startWorkout(store, live, notice, { workout, workoutId: workout.id, isSaved: true }).finally(() => { busy = false; });
  };

  function card(workout) {
    const { id, name, blocks } = workout;
    const movements = blocks.flatMap(({ items }) => items.map((item) => itemName(item, exercises)));
    return make('li', { class: 'workout' },
      make('div', { class: 'workout-head' },
        make('span', { class: 'row-name' }, name),
        isReady(workout) ? make('span', { class: 'length' }, formatEstimate(estimateSec(workout))) : null),
      isReady(workout) ? null : make('span', { class: 'note row-extra' }, 'Not finished: a block has no movements'),
      movements.length > 0 ? make('span', { class: 'row-detail row-extra' }, movements.join(', ')) : null,
      done.has(id) ? make('span', { class: 'row-detail row-extra' }, `Last done ${showDay(done.get(id))}`) : null,
      drafts.read(workout) ? make('span', { class: 'note row-extra' }, 'Has changes that are not saved yet') : null,
      make('div', { class: 'text-actions' },
        isReady(workout) ? named('Start', name, button('Start', () => start(workout), 'small-button main')) : null,
        named('Edit', name, make('a', { class: 'link', href: `#workouts/${id}` }, 'Edit')),
        named('Duplicate', name, button('Duplicate', () => duplicate(workout), 'link')),
        named('Delete', name, button('Delete', () => remove(workout), 'link quiet'))));
  }

  async function show() {
    const workouts = sortWorkouts(await store.readWorkouts());
    const newText = newWorkoutText(drafts);
    newLink.replaceChildren(...(workouts.length > 0
      ? [make('a', { class: 'small-button main', href: '#workouts/new' }, icon('plus'), newText)]
      : []));
    list.replaceChildren(...(workouts.length > 0
      ? [make('ul', { class: 'cards' }, workouts.map(card))]
      : [make('div', { class: 'empty' },
        make('p', {}, 'No workouts yet.'),
        make('a', { class: 'button', href: '#workouts/new' }, drafts.read(null) ? newText : 'Build your first workout'))]));
  }
  await show();

  return {
    keepScroll: true,
    content: make('div', {},
      make('header', { class: 'title-row' }, title('Workouts'), newLink),
      make('a', { class: 'button secondary', href: '#workouts/ask-claude' }, 'Ask Claude for a workout'),
      notice,
      list),
  };
};
