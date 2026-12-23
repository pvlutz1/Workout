// What was done in a session: working it out, checking it and putting it into
// words (SPEC.md section 5). There is one result per block:
//   slots, reps  { blockId, entries: [{ itemIndex, set, round, reps or sec, load }] }  0 is not done
//   open         { blockId, sets: [{ rounds, extraReps }], loads }
//   timed        { blockId, intervals, reps, loads }  reps is null when not given
//   for time     { blockId, finished, totalSec, roundSecs, loads }
import { dayOf, mondayOf } from './days.js';
import { formatClock } from './format.js';
import { EVENT_TYPES, sessionState } from './session.js';
import { areBlocks, describeLoad, isLoad, LIMITS, usesSlots } from './workout.js';

export const EFFORTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const toSeconds = (ms) => Math.round(ms / 100) / 10;
export const hasEntries = (block) => block.type === 'reps' || usesSlots(block);
export const amountOf = (entry) => entry.reps ?? entry.sec;

export function makeResults(plan, steps, records) {
  return plan.blocks.map((block, blockIndex) => {
    const work = steps
      .map((step, index) => ({ ...step, record: records.get(index) }))
      .filter((step) => step.blockIndex === blockIndex && step.phase === 'work');
    const blockId = block.id;
    const loads = block.items.map(({ load }) => load);
    if (hasEntries(block)) {
      return {
        blockId,
        entries: work.map(({ itemIndex, set, round = 0, record }) => {
          const { target, load } = block.items[itemIndex];
          const amount = target.kind === 'time' ? { sec: target.sec } : { reps: target.reps };
          const [[unit, value]] = Object.entries(amount);
          return { itemIndex, set, round, [unit]: record?.done ? value : 0, load };
        }),
      };
    }
    if (block.type === 'circuit') {
      return { blockId, sets: work.map(({ record }) => ({ rounds: record?.taps.length ?? 0, extraReps: 0 })), loads };
    }
    if (block.type === 'timed') {
      return { blockId, intervals: work.filter(({ record }) => record?.done).length, reps: null, loads };
    }
    const { done = false, ms = 0, taps = [] } = work[0].record ?? {};
    return {
      blockId,
      finished: done,
      totalSec: toSeconds(ms),
      roundSecs: taps.map((at, index) => toSeconds(at - (taps[index - 1] ?? 0))),
      loads,
    };
  });
}

export const newReview = (plan, steps, records) => ({ results: makeResults(plan, steps, records), effort: null, note: '' });

export function createSession(active, steps, id, now) {
  const { plan, workoutId, startedAt, timeZone, events, review } = active;
  const state = sessionState(plan, steps, events, Date.parse(now));
  const { results, effort, note } = review ?? newReview(plan, steps, state.records);
  return {
    id,
    workoutId,
    workoutName: plan.name,
    startedAt,
    timeZone,
    durationSec: toSeconds(state.totalMs),
    status: state.isComplete ? 'complete' : 'partial',
    plan,
    events,
    results,
    effort,
    note: note.trim(),
    createdAt: now,
    updatedAt: now,
  };
}

// Words

export const sessionName = ({ workoutName }) => workoutName || 'Workout without a name';

const amountText = (entry) =>
  (entry.sec === undefined ? `${entry.reps} rep${entry.reps === 1 ? '' : 's'}` : formatClock(entry.sec));

// "3 × 15 reps, 50 lb · 2 × 10 reps, 25 lb · 1 not done"
export function describeEntries(entries, side) {
  const eachSide = side === 'each' ? ' each side' : '';
  const groups = [];
  for (const entry of entries) {
    const text = amountOf(entry) === 0
      ? 'not done'
      : [amountText(entry) + eachSide, describeLoad(entry.load)].filter(Boolean).join(', ');
    if (groups.at(-1)?.text === text) groups.at(-1).count += 1;
    else groups.push({ text, count: 1 });
  }
  return groups
    .map(({ text, count }) => (text === 'not done' ? `${count} ${text}` : `${count} × ${text}`))
    .join(' · ');
}

export function describeOutcome(block, result) {
  if (block.type === 'timed') {
    const reps = result.reps === null ? '' : `, ${result.reps} rep${result.reps === 1 ? '' : 's'}`;
    return `${result.intervals} of ${block.rounds} rounds${reps}`;
  }
  if (block.type === 'forTime') {
    return result.finished
      ? `Finished in ${formatClock(result.totalSec)}`
      : `Not finished: ${result.roundSecs.length} of ${block.rounds} rounds in ${formatClock(result.totalSec)}`;
  }
  const rounds = result.sets.reduce((total, set) => total + set.rounds, 0);
  return `${rounds} full round${rounds === 1 ? '' : 's'}`;
}

// The log

export function lastDone(sessions) {
  const latest = new Map();
  for (const { workoutId, startedAt } of sessions) {
    if (workoutId && !(latest.get(workoutId) > startedAt)) latest.set(workoutId, startedAt);
  }
  return latest;
}

export const sortSessions = (sessions) => [...sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt));

// now is { startedAt, timeZone }: the current time and the phone's time zone.
export function thisWeek(entries, now) {
  const monday = mondayOf(dayOf(now));
  const done = entries.filter((entry) => mondayOf(dayOf(entry)) === monday);
  return { count: done.length, seconds: done.reduce((total, { durationSec }) => total + durationSec, 0) };
}

// Correcting a saved entry. The total time follows when the time of a block done
// for time is corrected. The plan and the events stay as they were.
export function correctSession(session, { results, effort, note }, now) {
  const timed = (list) => list.reduce((total, { totalSec = 0 }) => total + totalSec, 0);
  const change = timed(results) - timed(session.results);
  return {
    ...session,
    results,
    effort,
    note: note.trim(),
    durationSec: change === 0 ? session.durationSec : Math.max(0, Math.round((session.durationSec + change) * 10) / 10),
    updatedAt: now,
  };
}

// Checking what comes from a file

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value) => Number.isInteger(value) && value >= 0;
export const isDuration = (value) => Number.isFinite(value) && value >= 0;
const isListOf = (value, check) => Array.isArray(value) && value.every(check);

export const isPlan = (plan) => isObject(plan) && typeof plan.name === 'string' && typeof plan.note === 'string' &&
  areBlocks(plan.blocks) && plan.blocks.length > 0 && plan.blocks.every(({ items }) => items.length > 0 &&
    items.every(({ level, equipment }) => (level === null || typeof level === 'string') &&
      isListOf(equipment, (each) => typeof each === 'string')));

export const areEvents = (events) => isListOf(events, (event) => isObject(event) &&
  EVENT_TYPES.includes(event.type) && typeof event.at === 'string' && !Number.isNaN(Date.parse(event.at))) &&
  events[0]?.type === 'start';

function isResult(block, result) {
  if (!isObject(result) || result.blockId !== block.id) return false;
  if (hasEntries(block)) {
    return isListOf(result.entries, (entry) => isObject(entry) && isCount(entry.set) && isCount(entry.round) &&
      isLoad(entry.load) && Boolean(block.items[entry.itemIndex]) &&
      (block.items[entry.itemIndex].target.kind === 'time' ? isDuration(entry.sec) : isCount(entry.reps)));
  }
  if (!isListOf(result.loads, isLoad) || result.loads.length !== block.items.length) return false;
  if (block.type === 'timed') return isCount(result.intervals) && (result.reps === null || isCount(result.reps));
  if (block.type === 'forTime') {
    return typeof result.finished === 'boolean' && isDuration(result.totalSec) && isListOf(result.roundSecs, isDuration);
  }
  return isListOf(result.sets, (set) => isObject(set) && isCount(set.rounds) && isCount(set.extraReps));
}

// plan must have passed isPlan.
export const areResults = (plan, results) => Array.isArray(results) && results.length === plan.blocks.length &&
  results.every((result, index) => isResult(plan.blocks[index], result));

export const isEffort = (value) => value === null || EFFORTS.includes(value);
export const RESULT_LIMITS = { amount: { min: 0, max: LIMITS.reps.max }, seconds: { min: 0, max: LIMITS.seconds.max } };
