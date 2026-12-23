// Saved runs: records, duplicates, corrections and weekly miles (SPEC.md section 8).
import { METERS_PER_MILE } from './format.js';
import { fastestSecs, makeRoute } from './route.js';
import { MAX_SPEED } from './run.js';

export const RUN_RECORDS = [
  { key: 'mile', label: '1 mile', meters: METERS_PER_MILE, toSet: 'Run 1 mile to set this.' },
  { key: '5k', label: '5K', meters: 5000, toSet: 'Run 5K (3.11 mi) to set this.' },
  { key: '10k', label: '10K', meters: 10_000, toSet: 'Run 10K (6.21 mi) to set this.' },
];
export const MAX_MILES = 200;
const LEAST_BY_HAND = 0.995;
const MOST_BY_HAND = 1.02;
const SAME_START_MS = 5000;
const SAME_DISTANCE = 0.05;
// Totals in miles have two decimals, so 10K reads 6.21 mi, which is 6 m short.
const ROUNDING_METERS = 0.005 * METERS_PER_MILE;

const byRecord = (values) => Object.fromEntries(RUN_RECORDS.map(({ key }, index) => [key, values[index]]));
const numbersOf = ({ distanceMeters, runSec }) => ({ distanceMeters, runSec });
const isSameDistance = (one, other) => Math.abs(one - other) <= SAME_DISTANCE * other;

// The run's result for each record. route is null for a run entered by hand.
function findBests({ distanceMeters, runSec, gps, original }, route) {
  if (route === null) {
    return byRecord(RUN_RECORDS.map(({ meters }) =>
      (distanceMeters >= meters * LEAST_BY_HAND && distanceMeters <= meters * MOST_BY_HAND ? runSec : null)));
  }
  const shortfall = distanceMeters === gps.distanceMeters ? 0 : ROUNDING_METERS;
  const secs = fastestSecs(route, RUN_RECORDS.map(({ meters }) => meters), distanceMeters, shortfall);
  const slower = original ? runSec / original.runSec : 1;
  return byRecord(secs.map((sec) => (sec === null ? null : sec * slower)));
}

const newRun = (fields, id, now) => ({ id, ...fields, original: null, createdAt: now, updatedAt: now });

// measured comes from measureRun and withSummary. Returns the run and its route.
export function createImportedRun(measured, timeZone, id, now) {
  const { startedAt, distanceMeters, runSec, elapsedSec, gps, droppedPoints, segments } = measured;
  const run = newRun({
    startedAt, timeZone, source: 'gpx', distanceMeters, runSec, elapsedSec, gps, droppedPoints, note: '',
  }, id, now);
  const route = { id, runId: id, segments: makeRoute(segments), createdAt: now, updatedAt: now };
  return { run: { ...run, bests: findBests(run, route.segments) }, route };
}

export function createManualRun({ startedAt, timeZone, distanceMeters, runSec, note }, id, now) {
  const run = newRun({
    startedAt, timeZone, source: 'manual', distanceMeters, runSec, elapsedSec: null, gps: null, droppedPoints: 0, note: note.trim(),
  }, id, now);
  return { ...run, bests: findBests(run, null) };
}

// Going back to the original numbers takes the mark "corrected" off again.
export function correctRun(run, route, { distanceMeters, runSec }, now) {
  const first = run.original ?? numbersOf(run);
  const isOriginal = distanceMeters === first.distanceMeters && runSec === first.runSec;
  const corrected = { ...run, distanceMeters, runSec, original: isOriginal ? null : first, updatedAt: now };
  return { ...corrected, bests: findBests(corrected, route) };
}

// The words for what is wrong with a typed run, or null.
export function runProblem({ distanceMeters, runSec }) {
  if (distanceMeters === null) return 'Enter the distance.';
  if (!(runSec > 0)) return 'Time must be more than zero.';
  return distanceMeters / runSec > MAX_SPEED ? 'Nobody runs that fast. Check the distance and the time.' : null;
}

// 3.11 mi is as close as two decimals get to 5K, so it is taken as 5K.
export function milesToMeters(miles) {
  const record = RUN_RECORDS.find(({ meters }) => Number((meters / METERS_PER_MILE).toFixed(2)) === miles);
  return record?.meters ?? miles * METERS_PER_MILE;
}

// Days and weeks

// The date where the run was, such as '2026-12-20'.
export function dayOf({ startedAt, timeZone }) {
  const write = (options) => {
    const parts = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: '2-digit', day: '2-digit', ...options })
      .formatToParts(new Date(startedAt));
    const [year, month, day] = ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type).value);
    return `${year}-${month}-${day}`;
  };
  try {
    return write({ timeZone });
  } catch {
    return write({}); // a time zone this browser doesn't know
  }
}

export function mondayOf(day) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

export const sortRuns = (runs) => [...runs].sort((a, b) => b.startedAt.localeCompare(a.startedAt));

// Newest first: [{ monday, meters, runs }]. Weeks without a run are left out.
export function weeksOf(runs) {
  const weeks = new Map();
  for (const run of sortRuns(runs)) {
    const monday = mondayOf(dayOf(run));
    const week = weeks.get(monday) ?? { monday, meters: 0, runs: [] };
    week.meters += run.distanceMeters;
    week.runs.push(run);
    weeks.set(monday, week);
  }
  return [...weeks.values()].sort((a, b) => b.monday.localeCompare(a.monday));
}

export function weekWith(runs, startedAt, timeZone) {
  const monday = mondayOf(dayOf({ startedAt, timeZone }));
  return weeksOf(runs).find((week) => week.monday === monday) ?? { monday, meters: 0, runs: [] };
}

// Records and duplicates

// The first run to reach a time keeps the record.
export const bestRun = (runs, key) => sortRuns(runs).reverse()
  .filter(({ bests }) => bests[key] !== null)
  .reduce((best, run) => (best === null || run.bests[key] < best.bests[key] ? run : best), null);

// Compares the numbers from the files, so a corrected run is still recognized.
export const findDuplicate = (run, runs) => runs.find((other) => other.source === 'gpx' &&
  Math.abs(Date.parse(other.startedAt) - Date.parse(run.startedAt)) <= SAME_START_MS &&
  isSameDistance(run.distanceMeters, (other.original ?? other).distanceMeters)) ?? null;

export const findSameByHand = (run, runs) => runs.find((other) => other.source === 'manual' &&
  dayOf(other) === dayOf(run) && isSameDistance(run.distanceMeters, other.distanceMeters)) ?? null;

// Checking what comes from a file

const isPositive = (value) => Number.isFinite(value) && value > 0;
const isObject = (value) => typeof value === 'object' && value !== null;
const areNumbers = (value) => isObject(value) && isPositive(value.distanceMeters) && isPositive(value.runSec);
const isImported = (source) => source === 'gpx';
export const RUN_FIELDS = {
  source: (value) => value === 'gpx' || value === 'manual',
  distanceMeters: isPositive,
  runSec: isPositive,
  elapsedSec: (value, { source }) => (isImported(source) ? isPositive(value) : value === null),
  gps: (value, { source }) => (isImported(source) ? areNumbers(value) : value === null),
  original: (value) => value === null || areNumbers(value),
  bests: (value) => isObject(value) && RUN_RECORDS.every(({ key }) => value[key] === null || isPositive(value[key])),
  droppedPoints: (value) => Number.isInteger(value) && value >= 0,
  note: (value) => typeof value === 'string',
};
