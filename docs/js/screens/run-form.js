// Typing in a run, and correcting the distance or time of a saved one.
import { formatClock, formatMiles, formatPace, METERS_PER_MILE } from '../core/format.js';
import { MAX_MILES, milesToMeters, RUN_RECORDS, runProblem } from '../core/runs.js';
import { button, make } from '../dom.js';
import { goBack, goInstead } from '../router.js';
import { choiceField, optionalField, timeField } from './fields.js';
import { backButton, title, trySave } from './parts.js';
import { notSavedHere } from './runs.js';

const toMiles = (meters) => (meters / METERS_PER_MILE).toFixed(2);

// Distance, time and the pace they make. A number that isn't touched keeps all
// its decimals. withButtons adds a button for each record distance.
function numbersPart({ distanceMeters = null, runSec = 0 }, { withButtons = false } = {}) {
  const numbers = { distanceMeters, runSec };
  const pace = make('div', { class: 'outcome', role: 'status' });
  const problem = make('p', { class: 'field-problem', role: 'alert' });
  const quick = make('div');

  function show() {
    problem.textContent = '';
    pace.replaceChildren(...(numbers.runSec !== null && !runProblem(numbers)
      ? [make('p', { class: 'split' }, formatPace(numbers.runSec, numbers.distanceMeters))] : []));
    if (withButtons) {
      quick.replaceChildren(choiceField({
        label: 'Distance', key: 'distance', value: numbers.distanceMeters,
        options: RUN_RECORDS.map(({ meters, label }) => ({ value: meters, label })),
        onchange: (meters) => {
          distance.set(toMiles(meters));
          quick.querySelector('[aria-pressed="true"]').focus();
        },
      }));
    }
  }
  const setMeters = (meters) => {
    numbers.distanceMeters = meters;
    show();
  };
  const distance = optionalField({
    label: 'Miles', value: distanceMeters === null ? null : toMiles(distanceMeters), inputmode: 'decimal',
    isGood: (miles) => miles >= 0.01 && miles <= MAX_MILES,
    problem: `Enter miles from 0.01 to ${MAX_MILES}.`,
    onchange: (miles) => setMeters(miles === null ? null : milesToMeters(miles)),
    onbad: () => setMeters(null),
  });
  const time = timeField({
    label: 'Time', value: runSec,
    onchange: (seconds) => {
      numbers.runSec = seconds;
      show();
    },
  });
  if (!withButtons) distance.line.classList.add('first');
  const root = make('div', {}, quick, distance.line, time, problem, pace);
  show();
  return {
    root,
    numbers,
    // Shows what is wrong and returns false, or returns true.
    check() {
      const invalid = root.querySelector('[aria-invalid="true"]');
      const wrong = runProblem(numbers);
      if (!invalid && !wrong) return true;
      if (!invalid) problem.textContent = wrong;
      const field = invalid ?? root.querySelector(numbers.distanceMeters === null ? 'input' : '.time-parts input');
      field.focus();
      field.scrollIntoView({ block: 'center' });
      return false;
    },
  };
}

function savingOnce(store, place) {
  let busy = false;
  return async (save) => {
    if (busy) return;
    busy = true;
    await trySave(store, place, save);
    busy = false;
  };
}

const two = (number) => String(number).padStart(2, '0');
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
};

export const newRunScreen = (store) => async () => {
  const part = numbersPart({}, { withButtons: true });
  const dateProblem = make('p', { id: 'run-date-problem', class: 'field-problem', role: 'alert' });
  const date = make('input', {
    id: 'run-day', type: 'date', max: today(), 'aria-describedby': dateProblem.id, oninput: () => checkDate(),
  });
  date.value = today();
  function checkDate() {
    // Browsers let a later date be typed in spite of the limit.
    dateProblem.textContent = date.value === '' ? 'Choose the date.'
      : date.value > today() ? "The date can't be in the future."
        : date.value < '1950-01-01' ? 'Check the year.' : '';
    date.setAttribute('aria-invalid', dateProblem.textContent !== '');
    return dateProblem.textContent === '';
  }
  const note = make('textarea', { id: 'run-note', rows: '3' });
  const problem = make('div');
  const once = savingOnce(store, problem);

  function save() {
    if (!checkDate()) {
      date.focus();
      return;
    }
    if (!part.check()) return;
    const [year, month, day] = date.value.split('-').map(Number);
    once(async () => {
      const { id } = await store.addManualRun({
        ...part.numbers,
        startedAt: new Date(year, month - 1, day, 12).toISOString(), // only the day is known
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        note: note.value,
      });
      goInstead(`runs/${id}`);
    });
  }

  return {
    tabs: false,
    content: make('div', { class: 'with-action-bar' },
      backButton('Back', 'runs'),
      title('Add a run'),
      make('section', {},
        make('div', { class: 'setting first' }, make('label', { for: 'run-day' }, 'Date'), date, dateProblem),
        part.root),
      make('section', {}, make('label', { class: 'field', for: 'run-note' }, 'Note, if you like'), note),
      problem,
      make('div', { class: 'action-bar' }, button('Save run', save))),
  };
};

export const correctRunScreen = (store) => async ({ id }) => {
  const run = (await store.readRuns()).find((candidate) => candidate.id === decodeURIComponent(id));
  if (!run) return notSavedHere();
  const { original } = run;
  const part = numbersPart(run);
  const problem = make('div');
  const once = savingOnce(store, problem);
  const saveNumbers = (numbers) => once(async () => {
    await store.correctRun(run.id, numbers);
    goBack(`runs/${id}`);
  });

  return {
    tabs: false,
    content: make('div', { class: 'with-action-bar' },
      backButton('Back', `runs/${id}`),
      title('Correct run'),
      make('p', { class: 'muted' }, 'Make the numbers match your watch. The first ones are kept.'),
      make('section', {}, part.root),
      original ? make('section', {},
        make('p', {}, `It was ${formatMiles(original.distanceMeters)} in ${formatClock(original.runSec)} at first.`),
        button('Go back to those numbers', () => saveNumbers(original), 'button secondary')) : null,
      problem,
      make('div', { class: 'action-bar' }, button('Save', () => { if (part.check()) saveNumbers(part.numbers); }))),
  };
};
