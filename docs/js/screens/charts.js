// The charts of the History tab (SPEC.md section 9). The choices are kept in the
// address, so Back finds them again.
import {
  exerciseWeeks, mileWeeks, pacePoints, RANGES, rangeStart, rowPoints, trainingWeeks, workoutPoints,
} from '../core/charts.js';
import { dayOf } from '../core/days.js';
import { formatClock, formatMeters, formatTenths } from '../core/format.js';
import { doneExercises, outcomeText, playedWorkouts } from '../core/progress.js';
import { STANDARD_PIECES } from '../core/rowing.js';
import { make } from '../dom.js';
import { noteInAddress } from '../router.js';
import { chart } from './chart.js';
import { choiceField } from './fields.js';
import { EMPTY, historyHead } from './history.js';
import { showDay, showWeek } from './sessions.js';

const WORKOUT = { name: 'Workouts', color: 'is-workout' };
const ROW = { name: 'Rowing', color: 'is-row' };
const RUN = { name: 'Running', color: 'is-run' };

const whole = (value) => Math.round(value).toLocaleString('en-US');
const nothing = (text = 'Nothing in this time.') => make('p', { class: 'muted' }, text);
const note = (text) => make('p', { class: 'muted chart-note' }, text);
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const weekPoints = (weeks) => weeks.map(({ monday, values }) =>
  ({ when: `Week of ${showWeek(monday)}`, axis: showWeek(monday), values }));
const timePoints = (points) => points.map(({ startedAt, timeZone, value, text }) => ({
  when: showDay(startedAt, timeZone), axis: showDay(startedAt, timeZone, { weekday: undefined }),
  time: Date.parse(startedAt), values: [value], text,
}));

const weekBars = (weeks, options) => chart({ kind: 'bars', points: weekPoints(weeks), ...options });
const dotLine = (points, options) => (points.length === 0 ? nothing() : chart({ kind: 'dots', points: timePoints(points), ...options }));
const hasSome = (weeks) => weeks.some(({ values }) => values.some((value) => value > 0));

function selectField({ label, options, value, onchange }) {
  const id = `chart-${label.toLowerCase()}`;
  const select = make('select', { id, onchange: () => onchange(select.value) },
    options.map((option) => make('option', { value: option.value, selected: option.value === value }, option.label)));
  return make('div', { class: 'chart-choice' }, make('label', { class: 'field', for: id }, label), select);
}

const DEFAULT_RANGE = '3m';

export const chartsScreen = (store) => async ({ options }) => {
  const sessions = await store.readSessions();
  const rows = await store.readRows();
  const runs = await store.readRuns();
  if (sessions.length + rows.length + runs.length === 0) {
    return { content: make('div', {}, historyHead('history/charts'), make('p', { class: 'empty' }, EMPTY)) };
  }
  const today = dayOf({ startedAt: new Date().toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  const workouts = playedWorkouts(sessions);
  const exercises = doneExercises(sessions);
  const mostDone = exercises.reduce((most, each) => (most && most.times >= each.times ? most : each), null);
  const latestRow = [...rows].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .find(({ pieceType }) => STANDARD_PIECES.some((piece) => piece.pieceType === pieceType));

  // What is asked for in the address, if it exists, or else the usual choice.
  const asked = (name, list, usual) => (list.includes(options.get(name)) ? options.get(name) : usual);
  const chosen = {
    range: asked('range', RANGES.map(({ value }) => value), DEFAULT_RANGE),
    workout: asked('workout', workouts.map(({ workoutId }) => workoutId), workouts[0]?.workoutId),
    exercise: asked('exercise', exercises.map(({ exerciseId }) => exerciseId), mostDone?.exerciseId),
    piece: asked('piece', STANDARD_PIECES.map(({ pieceType }) => pieceType), latestRow?.pieceType ?? STANDARD_PIECES[0].pieceType),
  };
  const start = () => rangeStart(chosen.range, today);
  function change(changes) {
    Object.assign(chosen, changes);
    const known = Object.entries(chosen).filter(([, value]) => value !== undefined);
    noteInAddress(`history/charts?${new URLSearchParams(known)}`);
  }

  // Each card draws itself again when one of its choices changes.
  const card = (heading, contents) => {
    const area = make('div');
    const show = () => area.replaceChildren(...contents(show).filter(Boolean));
    return { show, section: make('section', { class: 'chart-card' }, make('h2', {}, heading), area) };
  };

  const training = card('Training per week', () => {
    const weeks = trainingWeeks({ sessions, rows, runs }, start(), today);
    return hasSome(weeks) ? [weekBars(weeks, {
      label: 'Minutes of training per week', series: [WORKOUT, ROW, RUN], format: (value) => `${whole(value)} min`, tick: whole, axis: { isWhole: true },
    })] : [nothing()];
  });

  const workout = card('Saved workout', (show) => {
    if (workouts.length === 0) return [nothing('Finish a saved workout and its results will show up here.')];
    const { points, changed, measure } = workoutPoints(sessions, chosen.workout, start());
    const isTime = measure === 'time' || measure === 'held';
    const text = (value) => outcomeText({ measure, value, extra: 0 });
    return [
      selectField({
        label: 'Workout', value: chosen.workout, options: workouts.map(({ workoutId, name }) => ({ value: workoutId, label: name })),
        onchange: (value) => {
          change({ workout: value });
          show();
          workout.section.querySelector('select').focus();
        },
      }),
      dotLine(points.map((point) => ({ ...point, text: outcomeText(point.outcome) })), {
        label: 'Result each time', series: [WORKOUT], format: text, tick: isTime ? formatClock : whole,
        isLowBetter: measure === 'time', axis: { isTime, isWhole: true },
      }),
      measure === 'time' && points.length > 1 ? note('Faster is higher.') : null,
      measure === 'reps' && points.length > 0 ? note('Reps on each side count twice: 12 left and 12 right are 24.') : null,
      changed > 0 ? note(`Left out: ${plural(changed, 'result')} from before you changed the timing or movements.`) : null,
    ];
  });

  const exercise = card('Exercise', (show) => {
    if (exercises.length === 0) return [nothing('Finish a workout and its exercises will show up here.')];
    const { reps, seconds, pounds } = exerciseWeeks(sessions, chosen.exercise, start(), today);
    const part = (heading, drawing) => make('div', { class: 'chart-part' }, make('h3', {}, heading), drawing);
    const parts = [
      hasSome(reps) ? part('Total reps per week', weekBars(reps, {
        label: 'Total reps per week', series: [WORKOUT], format: (value) => plural(whole(value), 'rep'), tick: whole, axis: { isWhole: true },
      })) : null,
      hasSome(seconds) ? part('Time per week', weekBars(seconds, {
        label: 'Time per week', series: [WORKOUT], format: formatClock, axis: { isTime: true },
      })) : null,
      pounds.length > 0 ? part('Heaviest weight per week', chart({
        kind: 'dots', label: 'Heaviest weight per week', series: [WORKOUT], format: (value) => `${value} lb`, tick: String,
        points: pounds.map(({ monday, value }) => ({ ...weekPoints([{ monday, values: [value] }])[0], time: Date.parse(monday) })),
      })) : null,
    ].filter(Boolean);
    return [
      selectField({
        label: 'Exercise', value: chosen.exercise, options: exercises.map(({ exerciseId, name }) => ({ value: exerciseId, label: name })),
        onchange: (value) => {
          change({ exercise: value });
          show();
          exercise.section.querySelector('select').focus();
        },
      }),
      ...(parts.length > 0 ? parts : [nothing()]),
      hasSome(reps) ? note('Reps on each side count twice.') : null,
      pounds.length > 0 ? note('Two bells are added up: 2 × 25 lb is 50 lb.') : null,
    ];
  });

  const rowing = card('Rowing', (show) => {
    const piece = STANDARD_PIECES.find(({ pieceType }) => pieceType === chosen.piece);
    const isTimed = piece.targetSec !== null;
    const { points, left } = rowPoints(rows, piece, start());
    return [
      choiceField({
        label: 'Piece', key: 'piece', value: chosen.piece, options: STANDARD_PIECES.map(({ pieceType, label }) => ({ value: pieceType, label })),
        onchange: (value) => {
          change({ piece: value });
          show();
          rowing.section.querySelector('[aria-pressed="true"]').focus();
        },
      }),
      dotLine(points, isTimed
        ? { label: 'Distance in 30 minutes', series: [ROW], format: formatMeters, tick: whole, axis: { isWhole: true } }
        : {
          label: 'Split per 500 m', series: [ROW], format: (value) => `${formatTenths(value)} /500 m`, tick: formatClock,
          isLowBetter: true, axis: { isTime: true },
        }),
      !isTimed && points.length > 1 ? note('Faster is higher.') : null,
      left > 0 ? note(`Left out: ${plural(left, 'row')} that can't count as a best.`) : null,
    ];
  });

  const running = card('Running', () => {
    const miles = mileWeeks(runs, start(), today);
    if (!hasSome(miles)) return [nothing()];
    const paces = pacePoints(runs, start());
    return [
      make('div', { class: 'chart-part' }, make('h3', {}, 'Miles per week'), weekBars(miles, {
        label: 'Miles per week', series: [RUN], format: (value) => `${value.toFixed(2)} mi`, tick: String,
      })),
      make('div', { class: 'chart-part' }, make('h3', {}, 'Pace per run'), dotLine(paces, {
        label: 'Pace per run', series: [RUN], format: (value) => `${formatClock(value)} /mi`, tick: formatClock, isLowBetter: true, axis: { isTime: true },
      })),
      paces.length > 1 ? note('Faster is higher.') : null,
    ];
  });

  const cards = { training, workout, exercise, rowing, running };
  const ranges = make('div', { class: 'range' });
  function showRanges() {
    ranges.replaceChildren(choiceField({
      label: 'Time shown', key: 'range', value: chosen.range, options: RANGES,
      onchange: (range) => {
        change({ range });
        showAll();
        ranges.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
      },
    }));
  }
  function showAll() {
    showRanges();
    for (const { show } of Object.values(cards)) show();
  }
  showAll();

  // From an exercise or a finished workout, straight to its chart.
  const wanted = cards[options.get('show')];
  if (wanted) requestAnimationFrame(() => wanted.section.scrollIntoView());
  return {
    keepScroll: true,
    content: make('div', {}, historyHead('history/charts'), ranges, Object.values(cards).map(({ section }) => section)),
  };
};
