import { EQUIPMENT, labelOf, LEVELS, SIDES } from '../core/library.js';
import { formatClock } from '../core/format.js';
import { exerciseHistory } from '../core/progress.js';
import { sessionName } from '../core/results.js';
import { button, make } from '../dom.js';
import { goBack } from '../router.js';
import { offerUndo } from './library.js';
import { backButton, title, trySave } from './parts.js';
import { showDay } from './sessions.js';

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

const LATEST = 3;

// What was done of it lately, from the finished workouts.
function ownHistory(done, id) {
  if (done.length === 0) return null;
  const detail = ({ startedAt, timeZone, reps, sec, pounds }) => [
    showDay(startedAt, timeZone), reps > 0 ? `${reps} rep${reps === 1 ? '' : 's'}` : formatClock(sec), pounds === null ? '' : `${pounds} lb`,
  ].filter(Boolean).join(' · ');
  return make('section', {},
    make('h2', {}, 'Your history with it'),
    make('ul', { class: 'rows' }, done.slice(0, LATEST).map((entry) => make('li', {},
      make('a', { href: `#history/${encodeURIComponent(entry.session.id)}` },
        make('span', { class: 'row-name' }, sessionName(entry.session)),
        make('span', { class: 'row-detail' }, detail(entry)))))),
    make('a', { class: 'button secondary', href: `#history/charts?show=exercise&exercise=${encodeURIComponent(id)}` }, 'See its charts'));
}

export const exerciseScreen = (store) => async ({ id }) => {
  let exercise = (await store.readExercises()).find((candidate) => candidate.id === id);
  if (!exercise) return missingExercise();
  const history = ownHistory(exerciseHistory(await store.readSessions(), id), id);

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
      history,
      details),
  };
};
