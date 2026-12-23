import { estimateSec, formatEstimate, isReady, itemName, sortWorkouts } from '../core/workout.js';
import { button, make } from '../dom.js';
import { title, trySave, undoNotice } from './parts.js';

const named = (text, label, element) => {
  element.setAttribute('aria-label', `${text} ${label}`);
  return element;
};

export const newWorkoutText = (drafts) => (drafts.read(null) ? 'Continue new workout' : 'New workout');

export const workoutsScreen = (store, drafts) => async () => {
  const exercises = await store.readExercises();
  const list = make('div');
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

  function card(workout) {
    const { id, name, blocks } = workout;
    const movements = blocks.flatMap(({ items }) => items.map((item) => itemName(item, exercises)));
    return make('li', { class: 'workout' },
      make('span', { class: 'row-name' }, name),
      make('span', { class: 'row-detail' },
        isReady(workout) ? formatEstimate(estimateSec(workout)) : 'Not finished: a block has no movements'),
      movements.length > 0 ? make('span', { class: 'row-detail row-extra' }, movements.join(', ')) : null,
      drafts.read(workout) ? make('span', { class: 'note row-extra' }, 'Has changes that are not saved yet') : null,
      make('div', { class: 'button-row' },
        named('Edit', name, make('a', { class: 'small-button', href: `#workouts/${id}` }, 'Edit')),
        named('Duplicate', name, button('Duplicate', () => duplicate(workout), 'small-button')),
        named('Delete', name, button('Delete', () => remove(workout), 'small-button danger'))));
  }

  async function show() {
    const workouts = sortWorkouts(await store.readWorkouts());
    const newText = newWorkoutText(drafts);
    list.replaceChildren(...(workouts.length > 0
      ? [
        make('a', { class: 'button', href: '#workouts/new' }, newText),
        make('ul', { class: 'rows' }, workouts.map(card)),
      ]
      : [make('div', { class: 'empty' },
        make('p', {}, 'No workouts yet.'),
        make('a', { class: 'button', href: '#workouts/new' }, drafts.read(null) ? newText : 'Build your first workout'))]));
  }
  await show();

  return { keepScroll: true, content: make('div', {}, title('Workouts'), notice, list) };
};
