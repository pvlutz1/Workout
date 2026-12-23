import { make } from '../dom.js';
import { icon } from '../icons.js';
import { emptyFilters, exerciseFinder, exerciseLines } from './exercise-finder.js';
import { title, undoNotice } from './parts.js';

// Kept while the site is open, so coming back shows the same list.
const filters = emptyFilters();
let lastDeleted = null;

// The library offers to undo this the next time it opens.
export const offerUndo = (exercise) => { lastDeleted = exercise; };

const row = (exercise) => make('li', {}, make('a', { href: `#library/${exercise.id}` }, exerciseLines(exercise)));

export const libraryScreen = (store) => async () => {
  const finder = exerciseFinder({ exercises: await store.readExercises(), filters, row });
  const notice = make('div');

  if (lastDeleted) {
    const { id, name } = lastDeleted;
    undoNotice(store, notice, `Deleted ${name}.`, async () => {
      await store.restoreExercise(id);
      finder.update(await store.readExercises());
    });
  }
  lastDeleted = null;

  return {
    keepScroll: true,
    content: make('div', {},
      make('header', { class: 'title-row' },
        title('Library'),
        make('a', { class: 'small-button main', href: '#library/new' }, icon('plus'), 'Add')),
      notice,
      finder.parts),
  };
};
