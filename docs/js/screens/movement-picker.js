import { holdsOneMovement, newItem } from '../core/workout.js';
import { button, make } from '../dom.js';
import { goBack } from '../router.js';
import { emptyFilters, exerciseFinder, exerciseLines } from './exercise-finder.js';
import { backButton, title } from './parts.js';
import { missingWorkout, openWorkout, picking } from './workout-edit.js';

let filters = emptyFilters();

// Adds movements to one block, in the order they are tapped.
export const movementPickerScreen = (store, drafts) => async ({ id, options }) => {
  const opened = await openWorkout(store, drafts, id);
  const blockId = options.get('block');
  const block = opened?.workout.blocks.find((candidate) => candidate.id === blockId);
  if (!block) return missingWorkout();
  const { saved, workout } = opened;
  const exercises = await store.readExercises();

  const address = `${id} ${blockId}`;
  if (picking.address !== address) {
    Object.assign(picking, { address, ids: [] });
    filters = emptyFilters();
  }
  const onlyOne = holdsOneMovement(block);

  let marks = new Map();
  function toggle(exerciseId) {
    if (picking.ids.includes(exerciseId)) picking.ids = picking.ids.filter((picked) => picked !== exerciseId);
    else picking.ids = onlyOne ? [exerciseId] : [...picking.ids, exerciseId];
    show();
  }
  function row(exercise) {
    const mark = make('span', { class: 'pick-mark', 'aria-hidden': 'true' });
    const pick = make('button', { type: 'button', class: 'pick', onclick: () => toggle(exercise.id) },
      make('span', {}, exerciseLines(exercise)), mark);
    marks.set(exercise.id, { pick, mark });
    showMark(exercise.id);
    return make('li', {}, pick);
  }
  function showMark(exerciseId) {
    const { pick, mark } = marks.get(exerciseId);
    const place = picking.ids.indexOf(exerciseId);
    pick.setAttribute('aria-pressed', place >= 0);
    mark.textContent = place < 0 ? '' : onlyOne ? '✓' : String(place + 1);
  }

  const add = button('', () => {
    const items = picking.ids
      .map((exerciseId) => exercises.find((exercise) => exercise.id === exerciseId))
      .map((exercise) => newItem(exercise, block));
    drafts.keep(saved, {
      ...workout,
      blocks: workout.blocks.map((each) => (each === block ? { ...block, items: [...block.items, ...items] } : each)),
    });
    goBack(`workouts/${id}`);
  });
  function show() {
    marks.forEach((_, exerciseId) => showMark(exerciseId));
    const { length } = picking.ids;
    add.disabled = length === 0;
    add.textContent = length === 0 ? 'Tap a movement to choose it' : `Add ${length} movement${length === 1 ? '' : 's'}`;
  }

  const finder = exerciseFinder({ exercises, filters, row, addOptions: '&then=back' });
  show();

  return {
    tabs: false,
    onLeave() { picking.returned = true; },
    content: make('div', { class: 'with-action-bar' },
      backButton('Workout', `workouts/${id}`),
      title(onlyOne ? 'Choose a movement' : 'Add movements'),
      finder.parts,
      make('div', { class: 'action-bar' }, add)),
  };
};
