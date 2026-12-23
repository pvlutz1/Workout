// The numbers behind the charts (SPEC.md section 9). No drawing here.
import { addDays, dayOf, mondayOf, monthsBefore } from './days.js';
import { METERS_PER_MILE } from './format.js';
import { comparablePlays, exerciseHistory } from './progress.js';
import { splitOf, whyNoBest } from './rowing.js';

export const RANGES = [
  { value: '3m', label: '3 months', months: 3 },
  { value: '1y', label: '1 year', months: 12 },
  { value: 'all', label: 'All', months: null },
];
const FEWEST_WEEKS = 6; // fewer bars than this look like a mistake

// The first Monday of a range, or null for everything. today is a date.
export function rangeStart(range, today) {
  const { months } = RANGES.find(({ value }) => value === range);
  return months === null ? null : mondayOf(monthsBefore(today, months));
}
const isInRange = (start) => (entry) => start === null || dayOf(entry) >= start;

// One item for every week from the first entry to this week, also the empty
// ones: { monday, entries }.
export function byWeek(entries, start, today) {
  const weeks = new Map();
  for (const entry of entries.filter(isInRange(start))) {
    const monday = mondayOf(dayOf(entry));
    weeks.set(monday, [...(weeks.get(monday) ?? []), entry]);
  }
  if (weeks.size === 0) return [];
  const mondays = [...weeks.keys()].sort();
  const thisMonday = mondayOf(today);
  const last = mondays.at(-1) > thisMonday ? mondays.at(-1) : thisMonday;
  const early = addDays(last, -7 * (FEWEST_WEEKS - 1));
  const list = [];
  for (let monday = mondays[0] < early ? mondays[0] : early; monday <= last; monday = addDays(monday, 7)) {
    list.push({ monday, entries: weeks.get(monday) ?? [] });
  }
  return list;
}

const sum = (list, valueOf) => list.reduce((total, entry) => total + valueOf(entry), 0);
const weekly = (weeks, valueOf) => weeks.map(({ monday, entries }) => ({ monday, values: [valueOf(entries)] }));

// Whole minutes of workouts, rowing and running, in that order.
export function trainingWeeks({ sessions, rows, runs }, start, today) {
  const all = [
    ...sessions.map(({ startedAt, timeZone, durationSec }) => ({ startedAt, timeZone, kind: 0, sec: durationSec })),
    ...rows.map(({ startedAt, timeZone, durationSec }) => ({ startedAt, timeZone, kind: 1, sec: durationSec })),
    ...runs.map(({ startedAt, timeZone, runSec }) => ({ startedAt, timeZone, kind: 2, sec: runSec })),
  ];
  return byWeek(all, start, today).map(({ monday, entries }) => ({
    monday,
    values: [0, 1, 2].map((kind) => Math.round(sum(entries.filter((entry) => entry.kind === kind), ({ sec }) => sec) / 60)),
  }));
}

export const mileWeeks = (runs, start, today) =>
  weekly(byWeek(runs, start, today), (entries) => sum(entries, ({ distanceMeters }) => distanceMeters) / METERS_PER_MILE);

// The weeks of one exercise: { reps, seconds, pounds }. Pounds is the heaviest
// weight, and leaves out the weeks without one.
export function exerciseWeeks(sessions, exerciseId, start, today) {
  const weeks = byWeek(exerciseHistory(sessions, exerciseId), start, today);
  const pounds = weeks.flatMap(({ monday, entries }) => {
    const weights = entries.map((entry) => entry.pounds).filter((value) => value !== null);
    return weights.length > 0 ? [{ monday, value: Math.max(...weights) }] : [];
  });
  return {
    reps: weekly(weeks, (entries) => sum(entries, ({ reps }) => reps)),
    seconds: weekly(weeks, (entries) => sum(entries, ({ sec }) => sec)),
    pounds,
  };
}

// Charts with one point for each time. Oldest first: { startedAt, timeZone, value }.
const toPoints = (records, valueOf) => records
  .map((record) => ({ startedAt: record.startedAt, timeZone: record.timeZone, value: valueOf(record), record }))
  .sort((a, b) => a.startedAt.localeCompare(b.startedAt));

export function workoutPoints(sessions, workoutId, start) {
  const { plays, changed } = comparablePlays(sessions, workoutId);
  return {
    changed,
    measure: plays[0]?.outcome.measure ?? null,
    points: plays.filter(({ session }) => isInRange(start)(session)).map(({ session, outcome }) => ({
      startedAt: session.startedAt, timeZone: session.timeZone, value: outcome.value, outcome,
    })),
  };
}

// Only rows that can be a best, or a pause or a short row would look like
// progress. `left` counts the others.
export function rowPoints(rows, { pieceType, targetSec }, start) {
  const ofPiece = rows.filter((row) => row.pieceType === pieceType).filter(isInRange(start));
  const good = ofPiece.filter((row) => whyNoBest(row) === null);
  return {
    left: ofPiece.length - good.length,
    points: toPoints(good, (row) => (targetSec === null ? splitOf(row) : row.distanceMeters)),
  };
}

export const pacePoints = (runs, start) =>
  toPoints(runs.filter(isInRange(start)), ({ runSec, distanceMeters }) => runSec / (distanceMeters / METERS_PER_MILE));

// The lines and numbers beside a chart

const TIME_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 18_000, 36_000];
const MOST_STEPS = 4;

function niceStep(span, { isTime, isWhole }) {
  const least = span / MOST_STEPS;
  if (isTime) return TIME_STEPS.find((step) => step >= least) ?? Math.ceil(least / 36_000) * 36_000;
  const power = 10 ** Math.floor(Math.log10(least));
  const step = [1, 2, 5, 10].map((times) => times * power).find((each) => each >= least * 0.999999);
  return isWhole ? Math.max(1, step) : step;
}

// Round numbers from below the smallest value to above the largest.
export function axisTicks(smallest, largest, { fromZero = false, isTime = false, isWhole = false } = {}) {
  const low = fromZero ? 0 : smallest;
  const span = largest - low || Math.abs(largest) * 0.1 || 1;
  const step = niceStep(span, { isTime, isWhole });
  let first = Math.floor(low / step + 1e-9);
  let last = Math.ceil(largest / step - 1e-9);
  if (first === last) {
    if (!fromZero && first > 0) first -= 1;
    last += 1;
  }
  return Array.from({ length: last - first + 1 }, (_, index) => Number(((first + index) * step).toPrecision(12)));
}
