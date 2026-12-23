// Playing a workout (SPEC.md sections 5 and 6). A plan becomes a list of steps.
// Where the workout stands is always worked out from the steps, the events with
// their times, and the current time, so it is right after the phone was locked.
import { describeDose, labelOfBlock, usesSlots } from './workout.js';
import { formatClock } from './format.js';
import { COUNT_IN_SEC, PLAN_AHEAD_SEC, TOO_LATE_SEC } from './timer.js';

export const COUNTDOWN_SEC = 5;
export const EVENT_TYPES = ['start', 'pause', 'resume', 'skip', 'back', 'blockStart', 'roundDone', 'setDone', 'finish', 'end'];

// The full copy of a workout that a session keeps, with each exercise as it is
// today. History reads this copy, never the library.
export function makePlan({ name, note, blocks }, exercises) {
  const copyItem = (item) => {
    const exercise = exercises.find(({ id }) => id === item.exerciseId);
    return {
      ...item,
      exerciseName: exercise?.name ?? item.exerciseName,
      level: exercise?.level ?? null,
      equipment: exercise?.equipment ?? [],
    };
  };
  return structuredClone({
    name, note, blocks: blocks.map((block) => ({ ...block, items: block.items.map(copyItem) })),
  });
}

export function newActive({ workoutId, isSaved, plan, timeZone }, now) {
  return {
    id: 'active',
    kind: 'workout',
    workoutId,
    isSaved, // false when the plan has changes that aren't in a saved workout
    plan,
    startedAt: now,
    timeZone,
    events: [{ type: 'start', at: now }],
    seenAt: now,
    review: null,
    createdAt: now,
    updatedAt: now,
  };
}

// Steps. `sec` is null when the step waits for a tap. `marks` are the seconds at
// which something changes inside the step, and `holdSec` is where work turns
// into rest, if it does.

const range = (length) => Array.from({ length }, (_, index) => index);

function holdMarks({ target, side }) {
  if (target?.kind !== 'time') return [];
  return side === 'each' ? [target.sec, target.sec * 2] : [target.sec];
}

function slotStep(item, itemIndex, set, round) {
  const marks = holdMarks(item).filter((sec) => sec < item.slotSec);
  const isShorter = marks.length > 0 && marks.length === holdMarks(item).length;
  return { phase: 'work', itemIndex, set, round, sec: item.slotSec, marks, holdSec: isShorter ? marks.at(-1) : null };
}

const pauseStep = (phase, sec, set) => (sec > 0 ? [{ phase, set, sec, marks: [] }] : []);
const isLast = (index, length) => index === length - 1;

function blockSteps(block) {
  const { items, sets, rounds } = block;
  if (block.type === 'circuit') {
    return range(sets).flatMap((set) => [
      ...(usesSlots(block)
        ? range(block.roundsPerSet).flatMap((round) => items.map((item, index) => slotStep(item, index, set, round)))
        : [{ phase: 'work', set, sec: block.onSec, marks: [], tap: 'roundDone' }]),
      ...(isLast(set, sets) ? [] : pauseStep('break', block.breakSec, set)),
    ]);
  }
  if (block.type === 'reps') {
    return range(sets).flatMap((set) => [
      { phase: 'work', itemIndex: 0, set, sec: null, marks: holdMarks(items[0]), tap: 'setDone' },
      ...(isLast(set, sets) ? [] : pauseStep('rest', block.restSec, set)),
    ]);
  }
  if (block.type === 'timed') {
    const marks = items[0].side === 'each' ? [block.workSec / 2] : [];
    return range(rounds).flatMap((set) => [
      { phase: 'work', itemIndex: 0, set, sec: block.workSec, marks },
      ...(isLast(set, rounds) ? [] : pauseStep('rest', block.restSec, set)),
    ]);
  }
  return [{ phase: 'work', set: 0, sec: null, marks: [], tap: 'finish' }];
}

// Between blocks the player waits for a tap, because the next one may need
// other weights.
export function makeSteps({ blocks }) {
  const countdown = { phase: 'countdown', sec: COUNTDOWN_SEC, marks: [] };
  return blocks.flatMap((block, blockIndex) => [
    ...(blockIndex === 0 ? [] : [{ phase: 'ready', sec: null, marks: [], tap: 'blockStart' }]),
    countdown,
    ...blockSteps(block),
  ].map((step) => ({ ...step, blockIndex })));
}

const isBetweenBlocks = ({ phase }) => phase === 'countdown' || phase === 'ready';

// The state at a moment. records holds, by step, whether it was done, how long
// it took and when each round was tapped.
export function sessionState(plan, steps, events, nowMs) {
  let index = 0;
  let stepStart = 0; // these three count milliseconds without the pauses
  let clock = 0;
  let openingEnd = null;
  let visit = 0;
  let taps = [];
  let paused = false;
  let ended = false;
  let lastMs = Date.parse(events[0].at);
  const records = new Map();

  function leave(done, at) {
    // Something once done stays done, also after going back to it.
    if (done || !records.get(index)?.done) records.set(index, { done, ms: at - stepStart, taps });
  }
  function enter(next, at) {
    if (index === 0 && next > 0) openingEnd ??= at;
    index = next;
    stepStart = at;
    taps = [];
    visit += 1;
  }
  function moveClock(ms) {
    const time = Math.max(ms, lastMs); // the phone's clock may be set back
    if (!paused) clock += time - lastMs;
    lastMs = time;
    while (index < steps.length && steps[index].sec !== null && clock - stepStart >= steps[index].sec * 1000) {
      const at = stepStart + steps[index].sec * 1000;
      leave(true, at);
      enter(index + 1, at);
    }
  }
  const hasHeld = () => {
    const { holdSec } = steps[index];
    return Boolean(holdSec) && clock - stepStart >= holdSec * 1000;
  };
  function previous() {
    for (let at = index - 1; at >= 0; at -= 1) if (!isBetweenBlocks(steps[at])) return at;
    return index;
  }
  function apply(type) {
    const { tap, blockIndex } = steps[index];
    if (type === 'pause') paused = true;
    else if (type === 'resume') paused = false;
    else if (type === 'back') enter(previous(), clock);
    else if (type === 'skip' || type === 'end') {
      leave(hasHeld(), clock);
      if (type === 'end') ended = true;
      else enter(index + 1, clock);
    } else if (type === 'roundDone' && (tap === 'roundDone' || tap === 'finish')) {
      if (tap === 'roundDone' || taps.length < plan.blocks[blockIndex].rounds - 1) taps = [...taps, clock - stepStart];
    } else if (type === tap) {
      if (tap === 'finish') taps = [...taps, clock - stepStart];
      leave(true, clock);
      enter(index + 1, clock);
    }
  }

  for (const { type, at } of events.slice(1)) {
    moveClock(Date.parse(at));
    if (ended || index >= steps.length) break;
    apply(type);
  }
  if (!ended) moveClock(nowMs);

  const isOver = ended || index >= steps.length;
  const end = index >= steps.length ? stepStart : clock;
  return {
    index, visit, paused, isOver, records, taps,
    isComplete: index >= steps.length,
    step: steps[index] ?? null,
    clockMs: end,
    stepStartMs: stepStart,
    elapsedMs: end - stepStart,
    totalMs: openingEnd === null ? 0 : end - openingEnd, // without the opening countdown
  };
}

// The event that the large button makes now, or null when there is no button.
export function mainAction({ step, taps, paused, isOver }, plan) {
  if (!step?.tap || paused || isOver) return null;
  const isLastRound = step.tap !== 'finish' || taps.length >= plan.blocks[step.blockIndex].rounds - 1;
  return isLastRound ? step.tap : 'roundDone';
}

// After the site was closed, the workout is paused at the last moment it is
// known to have been open.
export function pauseWhereSeen(active) {
  const { events, seenAt } = active;
  const last = events.findLast(({ type }) => type === 'pause' || type === 'resume' || type === 'end');
  if (last?.type === 'pause' || last?.type === 'end') return active;
  const at = seenAt > events.at(-1).at ? seenAt : events.at(-1).at;
  return { ...active, events: [...events, { type: 'pause', at }] };
}

// Sounds

function stepCues(steps, index) {
  const { sec, marks } = steps[index];
  const ends = sec === null ? marks : [...marks, sec];
  return ends.flatMap((end, at) => {
    const from = ends[at - 1] ?? 0;
    const counts = range(COUNT_IN_SEC).map((number) => end - COUNT_IN_SEC + number).filter((atSec) => atSec > from);
    const isFinish = end === sec && isLast(index, steps.length);
    return [...counts.map((atSec) => ({ atSec, kind: 'count' })), { atSec: end, kind: isFinish ? 'finish' : 'change' }];
  });
}

// Sounds to hand to the sound clock now, each with its exact delay. `planned`
// is what this returned last time, or null after a tap. The step before is
// looked at too, in case a slow phone checked too late to plan its last sound.
export function nextSounds(steps, state, planned) {
  const now = state.clockMs / 1000;
  const from = planned?.upTo ?? now;
  const upTo = Math.max(from, now + PLAN_AHEAD_SEC);
  if (state.paused) return { cues: [], planned: null };
  const current = { index: state.index, startMs: state.stepStartMs };
  const visits = planned && planned.visit.index !== current.index ? [planned.visit, current] : [current];
  const cues = visits
    .filter(({ index }) => index < steps.length)
    .flatMap(({ index, startMs }) => stepCues(steps, index).map(({ atSec, kind }) => ({ at: startMs / 1000 + atSec, kind })))
    .filter(({ at }) => at > from && at <= upTo && at > now - TOO_LATE_SEC)
    .map(({ at, kind }) => ({ kind, delaySec: Math.max(0, at - now) }));
  return { cues, planned: { visit: current, upTo } };
}

// What the screen shows

const PHASE_WORDS = { work: 'Work', rest: 'Rest', break: 'Break', countdown: 'Get ready', ready: 'Block done' };

function whereInBlock(step, taps, block) {
  if (isBetweenBlocks(step)) return '';
  if (block.type === 'timed') return `Round ${step.set + 1} of ${block.rounds}`;
  if (block.type === 'forTime') return `Round ${taps.length + 1} of ${block.rounds}`;
  const set = `Set ${step.set + 1} of ${block.sets}`;
  if (step.phase !== 'work' || !usesSlots(block) || block.roundsPerSet === 1) return set;
  return `${set}, round ${step.round + 1} of ${block.roundsPerSet}`;
}

// The movements of a step: one, or all of them when the owner goes round.
function movementsOf(step, block) {
  const items = step.itemIndex === undefined ? block.items : [block.items[step.itemIndex]];
  return items.map((item) => ({ name: item.exerciseName, dose: describeDose(item, block) }));
}

function describeNext(plan, steps, index) {
  const next = steps[index + 1];
  if (!next) return 'Last one';
  if (next.phase === 'ready') return `Next: ${labelOfBlock(plan.blocks[next.blockIndex])}`;
  if (next.phase !== 'work') return `Next: ${PHASE_WORDS[next.phase].toLowerCase()}, ${formatClock(next.sec)}`;
  const movements = movementsOf(next, plan.blocks[next.blockIndex]);
  if (movements.length > 1) return 'Next: the next set';
  return `Next: ${[movements[0].name, movements[0].dose].filter(Boolean).join(', ')}`;
}

export function describeState(plan, steps, state) {
  const { step, index, elapsedMs, taps, paused } = state;
  const block = plan.blocks[step.blockIndex];
  const elapsed = elapsedMs / 1000;
  const isResting = Boolean(step.holdSec) && elapsed >= step.holdSec;
  const phase = isResting ? 'rest' : step.phase;
  const isWork = phase === 'work';
  // While resting, the large name is the movement to get ready for.
  const upcoming = steps.findIndex((each, at) => at > index && each.phase === 'work');
  const shown = isWork ? step : steps[upcoming] ?? step;

  const passed = step.marks.filter((mark) => mark <= elapsed).length;
  const end = step.sec === null ? null : step.marks[passed] ?? step.sec;
  const seconds = end === null ? Math.floor(elapsed) : Math.ceil(end - elapsed);
  const item = block.items[step.itemIndex];
  const isTimedSide = isWork && item?.side === 'each' && step.marks.length > 0;

  let hint = '';
  if (isTimedSide) hint = passed === 0 ? 'First side' : 'Switch sides';
  else if (isWork && step.tap === 'roundDone') hint = `${taps.length} round${taps.length === 1 ? '' : 's'} done`;
  if (isWork && step.sec === null && step.marks.length > 0 && passed === step.marks.length) hint = 'Time is up';

  return {
    phase: paused ? 'paused' : phase,
    phaseWord: paused ? `Paused: ${PHASE_WORDS[phase].toLowerCase()}` : PHASE_WORDS[phase],
    where: whereInBlock(step, taps, block),
    clock: step.phase === 'ready' ? '' : formatClock(seconds),
    isUpNext: !isWork && shown !== step,
    movements: movementsOf(shown, plan.blocks[shown.blockIndex]),
    hint,
    next: isWork ? describeNext(plan, steps, index) : '',
  };
}
