// What a finished workout adds up to, for comparing and for the charts
// (SPEC.md sections 5 and 9). Everything is read from the entry's own copy.
import { formatClock } from './format.js';
import { hasEntries, sessionName, sortSessions } from './results.js';

const LB_PER_KG = 2.20462;
const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
const isOpen = (block) => block.type === 'circuit' && block.pace === 'open';

// Both bells together, in pounds, or null without a weight.
export const poundsOf = (load) => (load.kind !== 'kettlebell' ? null
  : Math.round(load.count * load.value * (load.unit === 'kg' ? LB_PER_KG : 1) * 10) / 10);

// Reps left over at the end of an open circuit belong to the movements in their
// order. What doesn't fit goes to the last one.
function shareExtra(items, amounts, extraReps) {
  const shares = items.map(() => 0);
  let left = extraReps;
  const withReps = items.flatMap(({ target }, index) => (target.kind === 'reps' ? [index] : []));
  withReps.forEach((index, at) => {
    shares[index] = at === withReps.length - 1 ? left : Math.min(left, amounts[index]);
    left -= shares[index];
  });
  return shares;
}

function blockParts(block, result) {
  const sides = (item) => (item.side === 'each' ? 2 : 1);
  const part = (index, reps, sec, load) => {
    const { exerciseId, exerciseName } = block.items[index];
    return { exerciseId, exerciseName, reps, sec, load };
  };
  if (hasEntries(block)) {
    return result.entries.map(({ itemIndex, reps = 0, sec = 0, load }) => {
      const both = sides(block.items[itemIndex]);
      return part(itemIndex, reps * both, sec * both, load);
    });
  }
  if (block.type === 'timed') return [part(0, result.reps ?? 0, result.intervals * block.workSec, result.loads[0])];
  const amount = (item, kind, field) => (item.target.kind === kind ? item.target[field] * sides(item) : 0);
  const reps = block.items.map((item) => amount(item, 'reps', 'reps'));
  const extra = isOpen(block) ? result.sets.map(({ extraReps }) => shareExtra(block.items, reps, extraReps)) : [];
  const rounds = isOpen(block)
    ? sum(result.sets.map((set) => set.rounds))
    : result.finished ? block.rounds : result.roundSecs.length;
  return block.items.map((item, index) => part(
    index,
    rounds * reps[index] + sum(extra.map((shares) => shares[index])),
    rounds * amount(item, 'time', 'sec'),
    result.loads[index],
  ));
}

// Every movement that was done, with its reps, seconds and weight. Reps and
// seconds for each side count twice.
export const partsOf = ({ plan, results }) =>
  plan.blocks.flatMap((block, index) => blockParts(block, results[index])).filter(({ reps, sec }) => reps > 0 || sec > 0);

// The result of a workout

// Which number tells how a workout went: the finish time, the rounds, the reps,
// or the seconds held.
function measureOf({ blocks }) {
  if (blocks.every(({ type }) => type === 'forTime')) return 'time';
  if (blocks.every((block) => isOpen(block) || block.type === 'timed')) return 'rounds';
  const hasReps = blocks.some(({ items }) => items.some(({ target }) => target?.kind === 'reps'));
  return hasReps ? 'reps' : 'held';
}

// value is null when there is nothing to compare, such as a workout for time
// that wasn't finished.
export function outcomeOf(session) {
  const { plan, results } = session;
  const measure = measureOf(plan);
  if (measure === 'time') {
    return { measure, value: results.every(({ finished }) => finished) ? sum(results.map(({ totalSec }) => totalSec)) : null, extra: 0 };
  }
  if (measure === 'rounds') {
    const sets = results.flatMap((result) => result.sets ?? []);
    return {
      measure,
      value: sum(sets.map(({ rounds }) => rounds)) + sum(results.map(({ intervals = 0 }) => intervals)),
      extra: sum(sets.map(({ extraReps }) => extraReps)),
    };
  }
  return { measure, value: sum(partsOf(session).map((part) => (measure === 'reps' ? part.reps : part.sec))), extra: 0 };
}

const count = (number, word) => `${number.toLocaleString('en-US')} ${word}${number === 1 ? '' : 's'}`;
export function outcomeText({ measure, value, extra }) {
  if (value === null) return 'Not finished';
  if (measure === 'time') return formatClock(value);
  if (measure === 'held') return `${formatClock(value)} held`;
  if (measure === 'reps') return count(value, 'rep');
  return count(value, 'round') + (extra > 0 ? ` + ${count(extra, 'rep')}` : '');
}

function isBetter(one, other) {
  if (one.value === other.value) return one.extra > other.extra;
  return one.measure === 'time' ? one.value < other.value : one.value > other.value;
}

// Two workouts can be compared when their timing and movements are the same.
// Weight may differ. So may the reps where the reps themselves are the result.
const setupOf = ({ blocks }) => JSON.stringify(blocks.map(({ id, items, ...block }) => [
  Object.entries(block).sort(([one], [other]) => one.localeCompare(other)),
  items.map(({ exerciseId, target, side, slotSec }) =>
    [exerciseId, side, slotSec ?? null, hasEntries(block) ? target.kind : target ?? null]),
]));

const playsOf = (sessions, workoutId) => sortSessions(sessions).filter((session) => session.workoutId === workoutId);

// The results of one saved workout, oldest first, as far as they compare with
// the latest one. `changed` counts those with other timing or movements.
export function comparablePlays(sessions, workoutId) {
  const plays = playsOf(sessions, workoutId);
  const setup = setupOf(plays[0].plan);
  const same = plays.filter(({ plan }) => setupOf(plan) === setup);
  return {
    changed: plays.length - same.length,
    plays: same.reverse().map((session) => ({ session, outcome: outcomeOf(session) })).filter(({ outcome }) => outcome.value !== null),
  };
}

// Every workout in the history that was saved, the one done last first.
export function playedWorkouts(sessions) {
  const names = new Map();
  for (const session of sortSessions(sessions)) {
    const { workoutId } = session;
    if (workoutId !== null && !names.has(workoutId)) names.set(workoutId, sessionName(session));
  }
  return [...names].map(([workoutId, name]) => ({ workoutId, name }));
}

// The first to reach a result keeps the record.
const bestOf = (plays) => plays.reduce((best, play) => (best === null || isBetter(play.outcome, best.outcome) ? play : best), null);
export const bestPlay = (sessions, workoutId) => bestOf(comparablePlays(sessions, workoutId).plays);

// How a workout compares with the time before, or null if there was none.
export function compareWithLast(session, sessions) {
  if (session.workoutId === null) return null;
  const earlier = playsOf(sessions, session.workoutId)
    .filter(({ id, startedAt }) => id !== session.id && startedAt < session.startedAt);
  const [last] = earlier;
  if (!last) return null;
  const setup = setupOf(session.plan);
  const isSame = setupOf(last.plan) === setup;
  const outcome = outcomeOf(session);
  const before = bestOf(earlier.filter(({ plan }) => setupOf(plan) === setup).reverse()
    .map((each) => ({ outcome: outcomeOf(each) })).filter((play) => play.outcome.value !== null));
  return {
    last,
    isSame,
    outcome,
    lastOutcome: outcomeOf(last),
    isBest: outcome.value !== null && before !== null && isBetter(outcome, before.outcome),
  };
}

// One exercise

// Every exercise in the history, by name. The name is the one it had last.
export function doneExercises(sessions) {
  const names = new Map();
  for (const session of sortSessions(sessions)) {
    for (const { exerciseId, exerciseName } of partsOf(session)) {
      const known = names.get(exerciseId) ?? { exerciseId, name: exerciseName, times: 0, lastSession: null };
      if (known.lastSession !== session.id) known.times += 1;
      known.lastSession = session.id;
      names.set(exerciseId, known);
    }
  }
  return [...names.values()].map(({ exerciseId, name, times }) => ({ exerciseId, name, times }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

// What was done of one exercise in each workout, newest first.
export const exerciseHistory = (sessions, exerciseId) => sortSessions(sessions).flatMap((session) => {
  const parts = partsOf(session).filter((part) => part.exerciseId === exerciseId);
  if (parts.length === 0) return [];
  const weights = parts.map(({ load }) => poundsOf(load)).filter((pounds) => pounds !== null);
  return [{
    session,
    startedAt: session.startedAt,
    timeZone: session.timeZone,
    reps: sum(parts.map(({ reps }) => reps)),
    sec: sum(parts.map(({ sec }) => sec)),
    pounds: weights.length > 0 ? Math.max(...weights) : null,
  }];
});
