import { EQUIPMENT, labelOf, LEVELS, SIDES } from '../core/library.js';
import { button, make } from '../dom.js';
import { goBack } from '../router.js';
import { offerUndo } from './library.js';
import { backButton, title, trySave } from './parts.js';

const fact = (name, value) => make('div', {}, make('dt', {}, name), make('dd', {}, value));

function origin({ source, editedByMe }) {
  if (source === 'mine') return 'Added by you';
  return editedByMe ? 'Starting library, changed by you' : 'Starting library';
}

export function missingExercise() {
  return {
    content: make('div', {},
      backButton('Library', 'library'),
      title('Not in the library'),
      make('p', {}, 'This exercise isn\'t saved here.')),
  };
}

export const exerciseScreen = (store) => async ({ id }) => {
  let exercise = (await store.readExercises()).find((candidate) => candidate.id === id);
  if (!exercise) return missingExercise();

  const problem = make('div');
  const details = make('div');
  const save = (action) => trySave(store, problem, action);

  const setLevel = (level) => save(async () => {
    if (level === exercise.level) return;
    exercise = await store.changeExercise(id, { level });
    show();
  });
  let deleting = false; // a second tap would go back twice
  const remove = async () => {
    if (deleting) return;
    deleting = true;
    await save(async () => {
      offerUndo(await store.deleteExercise(id));
      goBack('library');
    });
    deleting = false;
  };
  const restore = () => save(async () => {
    exercise = await store.restoreExercise(id);
    show();
  });

  const levelButtons = LEVELS.map(({ value, label }) => {
    const choice = button(label, () => setLevel(value), 'chip');
    return { value, choice };
  });

  function show() {
    const isDeleted = exercise.deletedAt !== null;
    for (const { value, choice } of levelButtons) {
      choice.setAttribute('aria-pressed', value === exercise.level);
      choice.disabled = isDeleted;
    }
    const { equipment, muscles, instructions, side } = exercise;
    details.replaceChildren(
      make('dl', {},
        fact('Equipment', equipment.map((item) => labelOf(EQUIPMENT, item)).join(', ') || 'None listed'),
        fact('Sides', labelOf(SIDES, side)),
        fact('Muscles', muscles.join(', ') || 'None listed'),
        fact('From', origin(exercise))),
      make('h2', {}, 'How to do it'),
      instructions.length > 0
        ? make('ol', { class: 'steps' }, instructions.map((step) => make('li', {}, step)))
        : make('p', { class: 'muted' }, 'No instructions yet. Tap Edit to add some.'),
      ...(isDeleted
        ? [make('p', { class: 'banner' }, 'Deleted from library.'), button('Restore', restore)]
        : [
          make('a', { class: 'button secondary', href: `#library/${id}/edit` }, 'Edit'),
          button('Delete', remove, 'button danger'),
        ]));
  }
  show();

  return {
    content: make('div', {},
      backButton('Library', 'library'),
      title(exercise.name),
      make('fieldset', { class: 'chips' },
        make('legend', {}, 'Level'),
        levelButtons.map(({ choice }) => choice)),
      problem,
      details),
  };
};
