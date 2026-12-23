// Runs: the bests, the weeks, and one run with its route.
import { formatClock, formatMiles, formatPace } from '../core/format.js';
import { drawRoute } from '../core/route.js';
import { bestRun, RUN_RECORDS, sortRuns, weeksOf, weekWith } from '../core/runs.js';
import { button, make } from '../dom.js';
import { goBack } from '../router.js';
import { backButton, title, trySave } from './parts.js';
import { importButton } from './run-import.js';
import { showDate, showDay, showTime } from './sessions.js';

const SVG = 'http://www.w3.org/2000/svg';
const ROUTE_SIZE = 320;
const ROUTE_MARGIN = 14;
const MARK = 7;
const LONGER_SEC = 5; // a smaller difference than this isn't worth a line

export const notSavedHere = () => ({
  content: make('div', {}, backButton('Back', 'runs'), title('Not saved here'),
    make('p', {}, "This run isn't saved on this device.")),
});

export const thisWeekOf = (runs) =>
  weekWith(runs, new Date().toISOString(), Intl.DateTimeFormat().resolvedOptions().timeZone);

export const countRuns = (count) => `${count} run${count === 1 ? '' : 's'}`;

function recordLine(runs, { key, label, toSet }) {
  const best = bestRun(runs, key);
  const detail = best
    ? [showDay(best.startedAt, best.timeZone), best.original ? 'corrected' : ''].filter(Boolean).join(' · ')
    : toSet;
  const parts = [
    make('span', {}, make('span', { class: 'row-name' }, label), make('span', { class: 'row-detail' }, detail)),
    make('span', { class: 'best-value' }, best ? formatClock(best.bests[key]) : '–'),
  ];
  return best
    ? make('li', {}, make('a', { class: 'best', href: `#runs/${encodeURIComponent(best.id)}` }, parts))
    : make('li', { class: 'best' }, parts);
}

const runLine = (run) => make('li', {},
  make('a', { href: `#runs/${encodeURIComponent(run.id)}` },
    make('span', { class: 'row-name' }, `${formatMiles(run.distanceMeters)} · ${showDay(run.startedAt, run.timeZone)}`),
    make('span', { class: 'row-detail' }, [
      formatClock(run.runSec), formatPace(run.runSec, run.distanceMeters),
      run.source === 'manual' ? 'by hand' : '', run.original ? 'corrected' : '',
    ].filter(Boolean).join(' · '))));

export const runsScreen = (store) => async () => {
  const runs = sortRuns(await store.readRuns());
  const current = thisWeekOf(runs);
  const weeks = weeksOf(runs);
  const weekCard = ({ monday, meters, runs: ofWeek }) => make('section', {},
    make('div', { class: 'week-head' },
      make('h2', {}, monday === current.monday ? 'This week' : `Week of ${showDay(`${monday}T12:00:00Z`, 'UTC', { weekday: undefined })}`),
      make('span', { class: 'length' }, formatMiles(meters))),
    ofWeek.length > 0
      ? make('ul', { class: 'rows' }, ofWeek.map(runLine))
      : make('p', { class: 'muted' }, 'No runs yet this week.'));
  return {
    keepScroll: true,
    content: make('div', {},
      backButton('Today', 'today'),
      title('Runs'),
      importButton(),
      make('a', { class: 'button secondary', href: '#runs/new' }, 'Add a run by hand'),
      make('section', {},
        make('h2', {}, 'Your bests'),
        make('ul', { class: 'bests' }, RUN_RECORDS.map((record) => recordLine(runs, record))),
        make('p', { class: 'muted' }, 'The fastest stretch inside any run. Pauses count as time.')),
      runs.length === 0
        ? make('p', { class: 'empty' }, 'Import or add a run and it will show up here.')
        : [...(current.runs.length === 0 ? [current] : []), ...weeks].map(weekCard)),
  };
};

const draw = (tag, attributes, ...children) => {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
};
const startMark = ([x, y]) => draw('circle', { class: 'route-start', cx: x, cy: y, r: MARK });
const endMark = ([x, y]) => draw('rect', { class: 'route-end', x: x - MARK, y: y - MARK, width: 2 * MARK, height: 2 * MARK });
const markAlone = (mark) => draw('svg', { class: 'route-key', viewBox: '0 0 20 20', 'aria-hidden': 'true' }, mark([10, 10]));

function routeCard(route) {
  const { width, height, lines, start, end } = drawRoute(route, ROUTE_SIZE, ROUTE_MARGIN);
  return make('section', {},
    make('h2', {}, 'Route'),
    draw('svg', { class: 'route', viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': 'The route of this run, with north at the top' },
      ...lines.map((points) => draw('polyline', { class: 'route-line', points: points.join(' ') })),
      endMark(end), startMark(start)),
    make('p', { class: 'route-keys muted' },
      make('span', {}, markAlone(startMark), 'Start'), make('span', {}, markAlone(endMark), 'End')));
}

export const runScreen = (store) => async ({ id }) => {
  const runs = await store.readRuns();
  const run = runs.find((candidate) => candidate.id === decodeURIComponent(id));
  if (!run) return notSavedHere();
  const { startedAt, timeZone, source, distanceMeters, runSec, elapsedSec, gps, original, bests, droppedPoints, note } = run;
  const route = await store.readRoute(run.id);
  const first = original ?? run;
  const facts = [
    ['Time with pauses', elapsedSec !== null && elapsedSec > first.runSec + LONGER_SEC ? formatClock(elapsedSec) : null],
    ['Before correcting', original ? `${formatMiles(original.distanceMeters)} in ${formatClock(original.runSec)}` : null],
    ['From GPS points alone', gps && formatMiles(gps.distanceMeters) !== formatMiles(first.distanceMeters) ? formatMiles(gps.distanceMeters) : null],
    ['Bad GPS points ignored', droppedPoints > 0 ? droppedPoints.toLocaleString('en-US') : null],
  ].filter(([, value]) => value !== null);
  const reached = RUN_RECORDS.filter(({ key }) => bests[key] !== null);

  const problem = make('div');
  const deleteArea = make('div');
  function offerDelete() {
    deleteArea.replaceChildren(button('Delete run', () => {
      deleteArea.replaceChildren(make('div', { class: 'problem', role: 'group', 'aria-label': 'Delete run' },
        make('p', {}, "Delete this run and its route? Your bests and weekly miles are worked out without it, and you can't undo this."),
        button('Yes, delete it', () => trySave(store, problem, async () => {
          await store.deleteRun(run.id);
          goBack('runs');
        }), 'button danger'),
        button('No, keep it', offerDelete, 'button secondary')));
    }, 'button danger'));
  }
  offerDelete();

  const fact = (name, value, className) => make('div', { class: className }, make('dt', {}, name), make('dd', {}, value));
  return {
    content: make('div', {},
      backButton('Back', 'runs'),
      title(`Run, ${formatMiles(distanceMeters)}`),
      make('p', { class: 'muted' }, source === 'manual' ? `${showDate(startedAt, timeZone)}, added by hand` : showTime(startedAt, timeZone)),
      original ? make('p', { class: 'note' }, 'Corrected by you') : null,
      make('section', {}, make('dl', {},
        fact('Distance', formatMiles(distanceMeters), 'main-number'),
        fact('Time', formatClock(runSec), 'main-number'),
        fact('Pace', formatPace(runSec, distanceMeters), 'main-number'),
        facts.map(([name, value]) => fact(name, value)))),
      route ? routeCard(route) : null,
      reached.length > 0 ? make('section', {},
        make('h2', {}, source === 'manual' ? 'Counts for' : 'Fastest inside this run'),
        make('ul', { class: 'bests' }, reached.map(({ key, label }) => make('li', { class: 'best' },
          make('span', {}, make('span', { class: 'row-name' }, label),
            make('span', { class: 'row-detail' }, [
              bestRun(runs, key) === run ? `Your best ${label}` : '', original ? 'corrected' : '',
            ].filter(Boolean).join(' · '))),
          make('span', { class: 'best-value' }, formatClock(bests[key])))))) : null,
      note ? make('section', {}, make('p', { class: 'session-note' }, note)) : null,
      make('a', { class: 'button secondary', href: `#runs/${encodeURIComponent(run.id)}/correct` }, 'Correct distance or time'),
      deleteArea,
      problem),
  };
};
