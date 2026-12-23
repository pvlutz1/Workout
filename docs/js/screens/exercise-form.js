import { EQUIPMENT, findSameName, LEVELS, readExerciseForm, SIDES } from '../core/library.js';
import { button, make } from '../dom.js';
import { goBack, goInstead } from '../router.js';
import { missingExercise } from './exercise.js';
import { title, trySave } from './parts.js';

const EMPTY = { name: '', level: null, equipment: [], side: 'both', muscles: [], instructions: [] };

function choices(legend, type, name, options, isChosen, problem) {
  return make('fieldset', { 'aria-describedby': problem?.id },
    make('legend', {}, legend),
    options.map(({ value, label }) => make('label', {},
      make('input', { type, name, value, checked: isChosen(value) }), label)),
    problem);
}

// Adds an exercise, or edits one when the address has an id.
export const exerciseFormScreen = (store) => async ({ id, options }) => {
  const exercises = await store.readExercises();
  const current = id ? exercises.find((exercise) => exercise.id === id) : { ...EMPTY, name: options.get('name') ?? '' };
  if (!current) return missingExercise();

  const problems = {
    name: make('p', { id: 'name-problem', class: 'field-problem', role: 'alert' }),
    level: make('p', { id: 'level-problem', class: 'field-problem', role: 'alert' }),
  };
  const sameName = make('p', { class: 'note', role: 'status' });
  const saveProblem = make('div');

  const name = make('input', { id: 'exercise-name', type: 'text', autocomplete: 'off', 'aria-describedby': 'name-problem', oninput: () => warnAboutName() });
  name.value = current.name;
  const muscles = make('input', { id: 'exercise-muscles', type: 'text', autocomplete: 'off', autocapitalize: 'none' });
  muscles.value = current.muscles.join(', ');
  const instructions = make('textarea', { id: 'exercise-steps', rows: '8' });
  instructions.value = current.instructions.join('\n');

  function warnAboutName() {
    const same = findSameName(exercises, name.value, id);
    sameName.textContent = same ? `You already have “${same.name}”. You can still save this one.` : '';
  }
  warnAboutName();

  let saving = false;
  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const chosen = new FormData(form);
    const { fields, problems: found } = readExerciseForm({
      name: name.value,
      level: chosen.get('level'),
      equipment: chosen.getAll('equipment'),
      side: chosen.get('side'),
      muscles: muscles.value,
      instructions: instructions.value,
    });
    for (const [field, place] of Object.entries(problems)) place.textContent = found[field] ?? '';
    name.setAttribute('aria-invalid', 'name' in found);
    if (found.name) {
      name.focus();
      return;
    }
    if (found.level) {
      form.querySelector('input[name="level"]').focus();
      return;
    }
    saving = true;
    await trySave(store, saveProblem, async () => {
      if (id) {
        await store.changeExercise(id, fields);
        goBack(`library/${id}`);
      } else {
        const added = await store.addExercise(fields);
        // The movement picker asks to come back to it.
        if (options.get('then') === 'back') goBack('library');
        else goInstead(`library/${added.id}`);
      }
    });
    saving = false;
  }

  const form = make('form', { novalidate: true, onsubmit: submit },
    make('label', { class: 'field', for: 'exercise-name' }, 'Name'), name, problems.name, sameName,
    choices('Level', 'radio', 'level', LEVELS, (value) => value === current.level, problems.level),
    choices('Equipment', 'checkbox', 'equipment', EQUIPMENT, (value) => current.equipment.includes(value)),
    choices('Sides', 'radio', 'side', SIDES, (value) => value === current.side),
    make('label', { class: 'field', for: 'exercise-muscles' }, 'Muscles, with commas between them (optional)'), muscles,
    make('label', { class: 'field', for: 'exercise-steps' }, 'Instructions, one step per line (optional)'), instructions,
    saveProblem,
    make('button', { type: 'submit', class: 'button' }, 'Save'),
    button('Cancel', () => goBack('library'), 'button secondary'));

  return { tabs: false, content: make('div', {}, title(id ? 'Edit exercise' : 'Add an exercise'), form) };
};
