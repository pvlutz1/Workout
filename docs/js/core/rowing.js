// Rowing (SPEC.md sections 3.5 and 7). A piece runs on the same steps, events
// and timestamps as a workout: a countdown, then one long step.
import { ACTIVE_ID, ROW_UNITS } from './data-format.js';
import { formatClock, formatMeters, formatTenths } from './format.js';
import { COUNTDOWN_SEC, sessionState } from './session.js';

export const STANDARD_PIECES = [
  { pieceType: '500m', label: '500 m', targetMeters: 500, targetSec: null, toSet: 'Row 500 m to set this.' },
  { pieceType: '2k', label: '2k', targetMeters: 2000, targetSec: null, toSet: 'Row 2,000 m to set this.' },
  { pieceType: '5k', label: '5k', targetMeters: 5000, targetSec: null, toSet: 'Row 5,000 m to set this.' },
  { pieceType: '30min', label: '30 min', targetMeters: null, targetSec: 1800, toSet: 'Row 30 minutes to set this.' },
];
export const ROW_LIMITS = {
  targetMeters: { min: 100, max: 50_000 },
  distanceMeters: { max: 100_000 },
  strokeRate: { min: 1, max: 99 },
  strokes: { min: 1, max: 9999 },
};
export const RESISTANCES = [1, 2, 3, 4, 5, 6, 7, 8];
// Used until another is chosen. The monitor names no unit, and the owner takes
// its numbers for meters.
export const START_ROW_UNIT = 'm';
export const UNIT_CHOICES = [
  { value: 'm', label: 'Meters' },
  { value: 'km', label: 'Kilometers' },
  { value: 'mi', label: 'Miles' },
];
const METERS_IN = { m: 1, km: 1000, mi: 1609.344 };
const MOST_OVER = 1.02;

const toTenth = (number) => Math.round(number * 10) / 10;
const standard = (pieceType) => STANDARD_PIECES.find((piece) => piece.pieceType === pieceType);

// A type is one of the standard pieces, or 'distance' or 'time' with an amount.
// An amount that is a standard length makes that standard piece.
export function makePiece(type, amount) {
  const field = type === 'time' ? 'targetSec' : 'targetMeters';
  const known = standard(type) ?? STANDARD_PIECES.find((piece) => piece[field] === amount);
  if (known) return { pieceType: known.pieceType, targetMeters: known.targetMeters, targetSec: known.targetSec };
  return { pieceType: type, targetMeters: null, targetSec: null, [field]: amount };
}

export const pieceName = ({ pieceType, targetMeters, targetSec }) =>
  standard(pieceType)?.label ?? (targetSec === null ? formatMeters(targetMeters) : formatClock(targetSec));

// The timer

export const makeRowSteps = ({ targetSec }) => [
  { phase: 'countdown', sec: COUNTDOWN_SEC, marks: [] },
  targetSec === null
    ? { phase: 'work', sec: null, marks: [], tap: 'stop' }
    : { phase: 'work', sec: targetSec, marks: [] },
];

export function newActiveRow(piece, timeZone, now) {
  return {
    id: ACTIVE_ID,
    kind: 'row',
    piece,
    startedAt: now,
    timeZone,
    events: [{ type: 'start', at: now }],
    seenAt: now,
    review: null,
    createdAt: now,
    updatedAt: now,
  };
}

// What the monitor shows at a distance, with the decimals such monitors have.
export const formatReading = (meters, unit) =>
  (unit === 'km' || unit === 'mi' ? `${(meters / METERS_IN[unit]).toFixed(2)} ${unit}` : formatMeters(meters));

// The same parts as describeState in session.js gives for a workout.
export function describeRow(piece, steps, { step, elapsedMs, paused }, unit) {
  const elapsed = elapsedMs / 1000;
  const word = step.phase === 'work' ? 'Row' : 'Get ready';
  const whenItEnds = piece.targetSec === null
    ? `Tap Stop when the monitor shows ${formatReading(piece.targetMeters, unit)}`
    : 'Stops by itself';
  return {
    phase: paused ? 'paused' : step.phase,
    phaseWord: paused ? `Paused: ${word.toLowerCase()}` : word,
    where: '',
    clock: formatClock(step.sec === null ? Math.floor(elapsed) : Math.ceil(step.sec - elapsed)),
    isUpNext: false,
    movements: [{ name: pieceName(piece), dose: '' }],
    hint: '',
    next: paused ? '' : whenItEnds,
  };
}

// The saved row

// What was typed after the row. distance is in `unit`, as on the monitor.
export const newRowReview = (unit) =>
  ({ unit, distance: null, strokeRate: null, strokes: null, resistance: null, note: '' });

// A monitor that shows 0.31 mi can't show 500 m any better, so that reading
// counts as the target.
export function toMeters(distance, unit, { targetMeters }) {
  const isTarget = unit !== 'm' && targetMeters !== null &&
    distance === Number((targetMeters / METERS_IN[unit]).toFixed(2));
  return isTarget ? targetMeters : toTenth(distance * METERS_IN[unit]);
}

export const isGoodDistance = (distance, unit) =>
  distance > 0 && toTenth(distance * METERS_IN[unit]) > 0 && distance * METERS_IN[unit] <= ROW_LIMITS.distanceMeters.max;

// A saved row as it was typed. The distance is in `unit`, with its decimals.
export const reviewOfRow = ({ distanceMeters, strokeRate, strokes, resistance, note }, unit) => ({
  unit,
  distance: distanceMeters === null ? null : readingOf(distanceMeters, unit),
  strokeRate,
  strokes,
  resistance,
  note,
});
const readingOf = (meters, unit) => (unit === 'm' ? meters : Number((meters / METERS_IN[unit]).toFixed(2)));

// A distance that wasn't touched keeps all its decimals.
export function correctRow(row, { unit, distance, strokeRate, strokes, resistance, note, durationSec }, now) {
  const isSame = distance !== null && row.distanceMeters !== null && distance === readingOf(row.distanceMeters, unit);
  return {
    ...row,
    durationSec,
    distanceMeters: isSame ? row.distanceMeters : distance === null ? null : toMeters(distance, unit, row),
    strokes,
    strokeRate,
    resistance,
    note: note.trim(),
    updatedAt: now,
  };
}

// Pauses inside the row, not those before it began or after its last stroke.
function pausedMs(steps, events) {
  return events.reduce((total, { type, at }, index) => {
    const before = events[index - 1];
    if (type !== 'resume' || before.type !== 'pause') return total;
    const { step } = sessionState(undefined, steps, events.slice(0, index), Date.parse(before.at));
    return step?.phase === 'work' ? total + Math.max(0, Date.parse(at) - Date.parse(before.at)) : total;
  }, 0);
}

export function createRow({ piece, startedAt, timeZone, events, review }, steps, id, now) {
  const { totalMs } = sessionState(undefined, steps, events, Date.parse(now));
  const { unit, distance, strokeRate, strokes, resistance, note } = review ?? newRowReview(null);
  return {
    id,
    startedAt,
    timeZone,
    ...piece,
    durationSec: Math.max(0.1, toTenth(totalMs / 1000)),
    pausedSec: toTenth(pausedMs(steps, events) / 1000),
    distanceMeters: distance === null || unit === null ? null : toMeters(distance, unit, piece),
    strokes,
    strokeRate,
    resistance,
    note: note.trim(),
    createdAt: now,
    updatedAt: now,
  };
}

// Results

export const splitOf = ({ durationSec, distanceMeters }) =>
  (distanceMeters === null ? null : durationSec / (distanceMeters / 500));

export const averageRate = ({ strokeRate, strokes, durationSec }) =>
  strokeRate ?? (strokes === null ? null : Math.round(strokes / (durationSec / 60)));

// Null when the row can be a best of its piece, or else the reason it can't.
export function whyNoBest({ pieceType, targetMeters, targetSec, durationSec, pausedSec, distanceMeters }) {
  if (distanceMeters === null) return 'noDistance';
  if (!standard(pieceType)) return 'custom';
  if (pausedSec > 0) return 'paused';
  if (targetSec !== null) return durationSec < targetSec ? 'early' : null;
  if (distanceMeters < targetMeters) return 'short';
  return distanceMeters > targetMeters * MOST_OVER ? 'long' : null;
}

// What counts in a best: the time, or the distance of a timed piece.
export const bestResult = (row) => (row.targetSec === null ? formatRowTime(row) : formatMeters(row.distanceMeters));

export const sortRows = (rows) => [...rows].sort((a, b) => b.startedAt.localeCompare(a.startedAt));

// The first row to reach a result keeps it.
export function bestRow(rows, pieceType) {
  const isBetter = (one, other) => (one.targetSec === null
    ? one.durationSec < other.durationSec
    : one.distanceMeters > other.distanceMeters);
  return sortRows(rows).reverse()
    .filter((row) => row.pieceType === pieceType && whyNoBest(row) === null)
    .reduce((best, row) => (best === null || isBetter(row, best) ? row : best), null);
}

// Times that the clock ended by itself are whole, so they need no tenths.
export const formatRowTime = ({ targetSec, durationSec }) =>
  (targetSec === null ? formatTenths(durationSec) : formatClock(Math.floor(durationSec)));

export const formatSplit = (row) => `${formatTenths(splitOf(row))} /500 m`;

export const rowSummary = (row) => (row.distanceMeters === null
  ? formatRowTime(row)
  : `${formatMeters(row.distanceMeters)} · ${formatRowTime(row)} · ${formatSplit(row)}`);

// What a row means for the bests, compared with the other rows.
export function describeBest(row, others) {
  const name = pieceName(row);
  const because = {
    custom: () => '',
    noDistance: () => 'No distance, so there is no split and no best.',
    paused: () => "It was paused, so it can't be a best.",
    early: () => `It ended early, so it can't be a ${name} best.`,
    short: () => `Under ${formatMeters(row.targetMeters)}, so it can't be a ${name} best.`,
    long: () => `More than 2% over ${formatMeters(row.targetMeters)}, so it can't be a ${name} best.`,
  }[whyNoBest(row)];
  if (because) return because();
  const before = bestRow(others, row.pieceType);
  if (!before) return `Your first ${name} best`;
  return bestRow([...others, row], row.pieceType) === row
    ? `New ${name} best. Before: ${bestResult(before)}.`
    : `Your best ${name} is ${bestResult(before)}.`;
}

// Checking what comes from a file

const isPositive = (value) => Number.isFinite(value) && value > 0;
const isNullOr = (check) => (value) => value === null || check(value);
const isWithin = ({ min, max }) => (value) => Number.isInteger(value) && value >= min && value <= max;

export const isRowUnit = isNullOr((value) => ROW_UNITS.includes(value));
export const ROW_FIELDS = {
  pieceType: (value, { targetMeters, targetSec }) => {
    const known = standard(value);
    if (known) return targetMeters === known.targetMeters && targetSec === known.targetSec;
    return (value === 'distance' && isPositive(targetMeters) && targetSec === null) ||
      (value === 'time' && isPositive(targetSec) && targetMeters === null);
  },
  durationSec: isPositive,
  pausedSec: (value) => Number.isFinite(value) && value >= 0,
  distanceMeters: isNullOr(isPositive),
  strokes: isNullOr(isWithin(ROW_LIMITS.strokes)),
  strokeRate: isNullOr(isWithin(ROW_LIMITS.strokeRate)),
  resistance: isNullOr((value) => RESISTANCES.includes(value)),
  note: (value) => typeof value === 'string',
};
