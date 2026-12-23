// The History tab: everything that was done, and the records.
import { formatClock, formatMiles, formatPace } from '../core/format.js';
import { ENTRY_TYPES, listHistory } from '../core/history.js';
import { bestPlay, outcomeText, playedWorkouts } from '../core/progress.js';
import { sessionName } from '../core/results.js';
import { pieceName, rowSummary, STANDARD_PIECES } from '../core/rowing.js';
import { RUN_RECORDS } from '../core/runs.js';
import { make } from '../dom.js';
import { goInstead, noteInAddress } from '../router.js';
import { choiceField } from './fields.js';
import { recordRow, title } from './parts.js';
import { bestLine } from './rows.js';
import { recordLine } from './runs.js';
import { sessionDetail, showDay } from './sessions.js';

const VIEWS = [
  { route: 'history', label: 'List' },
  { route: 'history/records', label: 'Records' },
  { route: 'history/charts', label: 'Charts' },
];

// The title and the three views of the tab. Changing the view doesn't add a
// step for Back.
export const historyHead = (current) => make('header', { class: 'history-head' },
  title('History'),
  make('nav', { class: 'views', 'aria-label': 'History' }, VIEWS.map(({ route, label }) => make('a', {
    href: `#${route}`, 'aria-current': route === current ? 'page' : undefined,
    onclick: (event) => {
      event.preventDefault();
      if (route !== current) goInstead(route);
    },
  }, label))));

export const EMPTY = 'Finish a workout, row or run and it will show up here.';

const LINES = {
  workout: (session) => ({ route: 'history', word: 'Workout', name: sessionName(session), detail: sessionDetail(session) }),
  row: (row) => ({
    route: 'row', word: 'Row', name: pieceName(row), detail: `${showDay(row.startedAt, row.timeZone)} · ${rowSummary(row)}`,
  }),
  run: (run) => ({
    route: 'runs', word: 'Run', name: formatMiles(run.distanceMeters),
    detail: [showDay(run.startedAt, run.timeZone), formatClock(run.runSec), formatPace(run.runSec, run.distanceMeters)].join(' · '),
  }),
};

function entryLine({ type, record }) {
  const { route, word, name, detail } = LINES[type](record);
  return make('li', {}, make('a', { href: `#${route}/${encodeURIComponent(record.id)}` },
    make('span', { class: `kind is-${type}` }, word),
    make('span', { class: 'row-name' }, name),
    make('span', { class: 'row-detail' }, detail)));
}

const readAll = async (store) =>
  ({ sessions: await store.readSessions(), rows: await store.readRows(), runs: await store.readRuns() });

export const historyScreen = (store) => async ({ options }) => {
  const data = await readAll(store);
  const isEmpty = listHistory(data).length === 0;
  const filter = make('div');
  const list = make('div');
  function show(type) {
    const entries = listHistory(data, type);
    filter.replaceChildren(choiceField({
      label: 'Show', key: 'type', value: type, options: [{ value: null, label: 'All' }, ...ENTRY_TYPES],
      onchange: (value) => {
        noteInAddress(value === null ? 'history' : `history?type=${value}`);
        show(value);
        filter.querySelector('[aria-pressed="true"]').focus();
      },
    }));
    list.replaceChildren(entries.length > 0
      ? make('section', {}, make('ul', { class: 'rows' }, entries.map(entryLine)))
      : make('p', { class: 'empty' }, `No ${ENTRY_TYPES.find(({ value }) => value === type).label.toLowerCase()} yet.`));
  }
  if (!isEmpty) show(ENTRY_TYPES.find(({ value }) => value === options.get('type'))?.value ?? null);
  return {
    keepScroll: true,
    content: make('div', {}, historyHead('history'), isEmpty ? make('p', { class: 'empty' }, EMPTY) : [filter, list]),
  };
};

function workoutRecord(sessions, { workoutId, name }) {
  const best = bestPlay(sessions, workoutId);
  if (!best) return recordRow({ label: name, detail: 'Finish it to set this.', value: null, href: null });
  const { session, outcome } = best;
  const { extra } = outcome;
  return recordRow({
    label: name,
    detail: [extra > 0 ? `and ${extra} rep${extra === 1 ? '' : 's'}` : '', showDay(session.startedAt, session.timeZone)].filter(Boolean).join(' · '),
    value: outcomeText({ ...outcome, extra: 0 }),
    href: `#history/${encodeURIComponent(session.id)}`,
  });
}

export const recordsScreen = (store) => async () => {
  const { sessions, rows, runs } = await readAll(store);
  const workouts = playedWorkouts(sessions);
  const card = (heading, lines, note) => make('section', {},
    make('h2', {}, heading), make('ul', { class: 'bests' }, lines), make('p', { class: 'muted' }, note));
  return {
    keepScroll: true,
    content: make('div', {},
      historyHead('history/records'),
      card('Rowing', STANDARD_PIECES.map((piece) => bestLine(rows, piece)), 'Only compare these with rows on this machine.'),
      card('Running', RUN_RECORDS.map((record) => recordLine(runs, record)), 'The fastest stretch inside any run. Pauses count as time.'),
      workouts.length > 0
        ? card('Saved workouts', workouts.map((workout) => workoutRecord(sessions, workout)),
          'The best result since you last changed the timing or movements. The weight is not compared.')
        : make('section', {}, make('h2', {}, 'Saved workouts'), make('p', {}, 'Finish a saved workout to set its first record.'))),
  };
};
