// Correcting a finished workout or row. Runs have their own form.
import { reviewOfRow, correctRow, formatRowTime, pieceName, START_ROW_UNIT } from '../core/rowing.js';
import { sessionName } from '../core/results.js';
import { button, make } from '../dom.js';
import { goBack } from '../router.js';
import { timeField } from './fields.js';
import { backButton, title, trySave } from './parts.js';
import { resultFields, showWrongField } from './result-fields.js';
import { rowFields, showRowOutcome } from './row-fields.js';
import { showTime } from './sessions.js';

function notSaved(noun, fallback) {
  return {
    content: make('div', {}, backButton('Back', fallback), title('Not saved here'),
      make('p', {}, `This ${noun} isn't saved on this device.`)),
  };
}

// problemOf returns the words for what is wrong, or null.
function correctPage(store, { heading, about, fallback, fields, problemOf, save }) {
  const wrong = make('p', { class: 'field-problem', role: 'alert' });
  const problem = make('div');
  let busy = false;
  async function trySaving() {
    if (busy || showWrongField(root)) return;
    wrong.textContent = problemOf() ?? '';
    if (wrong.textContent) {
      wrong.scrollIntoView({ block: 'center' });
      return;
    }
    busy = true;
    await trySave(store, problem, async () => {
      await save();
      goBack(fallback);
    });
    busy = false;
  }
  const root = make('div', { class: 'with-action-bar' },
    backButton('Back', fallback),
    title(heading),
    about.map((text) => make('p', { class: 'muted' }, text)),
    fields,
    wrong,
    problem,
    make('div', { class: 'action-bar' }, button('Save', trySaving)));
  return { tabs: false, content: root };
}

export const correctSessionScreen = (store) => async ({ id }) => {
  const session = (await store.readSessions()).find((candidate) => candidate.id === decodeURIComponent(id));
  if (!session) return notSaved('workout', 'history');
  const { plan, results, effort, note } = session;
  let review = { results, effort, note };
  return correctPage(store, {
    heading: 'Correct workout',
    about: [`${sessionName(session)}, ${showTime(session.startedAt, session.timeZone)}`, 'Tap a movement to change it. 0 means not done.'],
    fallback: `history/${id}`,
    fields: resultFields({ plan, review, isSaved: true, onchange: (changed) => { review = changed; } }),
    problemOf: () => (review.results.some(({ finished, totalSec }) => finished && !(totalSec > 0)) ? 'Time must be more than zero.' : null),
    save: () => store.correctSession(session.id, review),
  });
};

export const correctRowScreen = (store) => async ({ id }) => {
  const rows = await store.readRows();
  const row = rows.find((candidate) => candidate.id === decodeURIComponent(id));
  if (!row) return notSaved('row', 'row');
  const { rowUnit } = await store.readSettings();
  const others = rows.filter((other) => other !== row);
  let { durationSec } = row;
  let review = reviewOfRow(row, rowUnit ?? START_ROW_UNIT);
  const outcome = make('div', { class: 'outcome', role: 'status' });
  const show = () => {
    if (durationSec > 0) showRowOutcome(outcome, correctRow(row, { ...review, durationSec }, row.updatedAt), others);
    else outcome.replaceChildren();
  };
  const { cards } = rowFields({
    review, outcome,
    onchange(changed) {
      review = changed;
      show();
    },
  });
  show();
  // The clock of a timed piece stopped by itself, so only the others can be late.
  const time = row.targetSec === null ? make('section', {}, timeField({
    label: 'Time', value: durationSec,
    onchange: (seconds) => {
      durationSec = seconds;
      show();
    },
  })) : null;
  return correctPage(store, {
    heading: 'Correct row',
    about: [`${pieceName(row)}, ${showTime(row.startedAt, row.timeZone)}`, `Saved as ${formatRowTime(row)}.`],
    fallback: `row/${id}`,
    fields: [time, ...cards],
    problemOf: () => (durationSec > 0 ? null : 'Time must be more than zero.'),
    save: () => store.correctRow(row.id, { ...review, durationSec }),
  });
};
