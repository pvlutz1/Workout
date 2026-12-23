// Rules for saved workouts and their blocks (SPEC.md sections 3.3 and 5).
import { formatClock } from './format.js';
import { SIDES } from './library.js';

export const PACES = [
  { value: 'slots', label: 'Slots' },
  { value: 'open', label: 'Open' },
];
export const LIMITS = {
  sets: { min: 1, max: 99 },
  rounds: { min: 1, max: 99 },
  reps: { min: 1, max: 999 },
  weight: { min: 0.5, max: 1000 },
  seconds: { min: 5, max: 3600 },
  rest: { min: 0, max: 3600 },
};

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isWhole = ({ min, max }) => (value) => Number.isInteger(value) && value >= min && value <= max;
const isOneOf = (options) => (value) => options.some((option) => option.value === value);

const isSets = isWhole(LIMITS.sets);
const isRounds = isWhole(LIMITS.rounds);
const isSeconds = isWhole(LIMITS.seconds);
const isRest = isWhole(LIMITS.rest);

// The settings of each kind of block: what a new one starts with, and what a
// saved one may hold. A circuit has two kinds, by its pace.
const KINDS = {
  slots: {
    start: { sets: 5, breakSec: 60, roundsPerSet: 1 },
    checks: { pace: isOneOf(PACES), sets: isSets, breakSec: isRest, roundsPerSet: isRounds },
  },
  open: {
    start: { sets: 5, breakSec: 60, onSec: 240 },
    checks: { pace: isOneOf(PACES), sets: isSets, breakSec: isRest, onSec: isSeconds },
  },
  reps: { start: { sets: 3, restSec: 60 }, checks: { sets: isSets, restSec: isRest }, single: true },
  timed: {
    start: { workSec: 30, restSec: 30, rounds: 8 },
    checks: { workSec: isSeconds, restSec: isRest, rounds: isRounds },
    single: true,
  },
  forTime: { start: { rounds: 3 }, checks: { rounds: isRounds } },
};
export const BLOCK_TYPES = [
  { value: 'circuit', label: 'Circuit', hint: 'Go round several movements for a set time, then take a break.' },
  { value: 'reps', label: 'Reps', hint: 'Sets of one movement, with rest between them.' },
  { value: 'timed', label: 'Timed', hint: 'One movement, switching between work and rest.' },
  { value: 'forTime', label: 'For time', hint: 'Finish all the reps as fast as you can.' },
];

const kindName = ({ type, pace }) => (type === 'circuit' ? pace : type);
const kindOf = (block) => KINDS[kindName(block)];
export const usesSlots = (block) => kindName(block) === 'slots';
// In a timed block the clock is the target.
export const usesTarget = (block) => block.type !== 'timed';

export const holdsOneMovement = (block) => kindOf(block).single === true;

// Making and changing

function nextBlockId(blocks) {
  const numbers = blocks.map(({ id }) => Number(/^b(\d+)$/.exec(id)?.[1] ?? 0));
  return `b${Math.max(0, ...numbers) + 1}`;
}

export function newBlock(type, blocks) {
  const kind = type === 'circuit' ? { type, pace: 'slots' } : { type };
  return { id: nextBlockId(blocks), ...kind, ...kindOf(kind).start, items: [] };
}

export const newWorkout = () => ({ name: '', note: '', blocks: [newBlock('circuit', [])] });

// Keeps the settings of the other pace, in case the owner changes back.
export const withPace = (block, pace) => ({ ...KINDS[pace].start, ...block, pace });

// Starting exercises that are held or carried, so they start with a time.
const HELD = new Set([
  'plank', 'side-plank', 'hollow-hold', 'dead-hang', 'l-sit-hang', 'suitcase-carry', 'farmers-carry', 'bear-crawl',
]);
export const START_TARGETS = { reps: { kind: 'reps', reps: 10 }, time: { kind: 'time', sec: 30 } };

function startLoad(equipment) {
  if (equipment.includes('kettlebell')) return { kind: 'kettlebell', count: 1, value: 25, unit: 'lb' };
  return equipment.includes('band') ? { kind: 'band', label: '' } : { kind: 'none' };
}

export function newItem({ id, name, starterId, equipment, side }, block) {
  return {
    exerciseId: id,
    exerciseName: name,
    target: { ...(HELD.has(starterId) ? START_TARGETS.time : START_TARGETS.reps) },
    load: startLoad(equipment),
    side,
    slotSec: block.items.at(-1)?.slotSec ?? 60,
  };
}

export function moveItem(list, from, to) {
  const moved = list.filter((_, index) => index !== from);
  moved.splice(to, 0, list[from]);
  return moved;
}

function cleanBlock(block) {
  const { id, type, items } = block;
  const settings = Object.keys(kindOf(block).checks).map((name) => [name, block[name]]);
  return {
    id,
    type,
    ...Object.fromEntries(settings),
    items: items.map(({ exerciseId, exerciseName, target, load, side, slotSec }) => ({
      exerciseId,
      exerciseName,
      ...(usesTarget(block) ? { target } : {}),
      load,
      side,
      ...(usesSlots(block) ? { slotSec } : {}),
    })),
  };
}

export const cleanWorkout = ({ name, note, blocks }) => ({
  name: name.trim().replace(/\s+/g, ' '),
  note: note.trim(),
  blocks: blocks.map(cleanBlock),
});

export const createWorkout = (workout, id, now) =>
  ({ id, ...cleanWorkout(workout), createdAt: now, updatedAt: now, deletedAt: null });
export const changeWorkout = (saved, workout, now) => ({ ...saved, ...cleanWorkout(workout), updatedAt: now });
export const deleteWorkout = (saved, now) => ({ ...saved, deletedAt: now, updatedAt: now });
export const restoreWorkout = (saved, now) => ({ ...saved, deletedAt: null, updatedAt: now });

export function copyName(name, workouts) {
  const used = new Set(workouts.filter(({ deletedAt }) => deletedAt === null).map((workout) => workout.name));
  const base = `${name.replace(/ copy( \d+)?$/, '')} copy`;
  let copy = base;
  for (let number = 2; used.has(copy); number += 1) copy = `${base} ${number}`;
  return copy;
}

export const sortWorkouts = (workouts, { deleted = false } = {}) => workouts
  .filter(({ deletedAt }) => (deletedAt !== null) === deleted)
  .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

// Working out times

const SECONDS_PER_REP = 3;
const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
const itemSec = ({ target, side }) =>
  (target.kind === 'time' ? target.sec : target.reps * SECONDS_PER_REP) * (side === 'each' ? 2 : 1);

// How long one set of a circuit lasts.
export const circuitOnSec = (block) =>
  (usesSlots(block) ? sum(block.items.map(({ slotSec }) => slotSec)) * block.roundsPerSet : block.onSec);

const BLOCK_SECONDS = {
  circuit: (block) => circuitOnSec(block) * block.sets + block.breakSec * (block.sets - 1),
  reps: ({ items, sets, restSec }) => sum(items.map(itemSec)) * sets + restSec * (sets - 1),
  timed: ({ workSec, restSec, rounds }) => workSec * rounds + restSec * (rounds - 1),
  forTime: ({ items, rounds }) => sum(items.map(itemSec)) * rounds,
};

export const estimateSec = ({ blocks }) =>
  sum(blocks.filter(({ items }) => items.length > 0).map((block) => BLOCK_SECONDS[block.type](block)));

export const formatEstimate = (seconds) =>
  (seconds < 60 ? 'under 1 min' : `about ${Math.round(seconds / 60)} min`);

export const isReady = ({ blocks }) => blocks.length > 0 && blocks.every(({ items }) => items.length > 0);

// The slot length of every movement, or null when they differ.
export function sharedSlotSec({ items }) {
  const [first] = items;
  return first && items.every(({ slotSec }) => slotSec === first.slotSec) ? first.slotSec : null;
}

export const isLongerThanSlot = (item, block) =>
  usesSlots(block) && item.target.kind === 'time' && itemSec(item) > item.slotSec;

// Describing in words

const count = (number, word) => `${number} ${word}${number === 1 ? '' : 's'}`;
const pause = (seconds, word) => (seconds === 0 ? `no ${word}` : `${formatClock(seconds)} ${word}`);

export function describeBlock(block) {
  const { sets, rounds } = block;
  switch (block.type) {
    case 'circuit':
      return `${formatClock(circuitOnSec(block))} on${sets > 1 ? `, ${pause(block.breakSec, 'break')}` : ''}`;
    case 'reps':
      return `${count(sets, 'set')}${sets > 1 ? `, ${pause(block.restSec, 'rest')}` : ''}`;
    case 'timed':
      return `${count(rounds, 'round')} of ${formatClock(block.workSec)}${rounds > 1 ? `, ${pause(block.restSec, 'rest')}` : ''}`;
    default:
      return count(rounds, 'round');
  }
}

export function describeLoad(load) {
  if (load.kind === 'none') return '';
  if (load.kind === 'band') return load.label ? `${load.label} band` : 'band';
  return `${load.count === 2 ? '2 × ' : ''}${load.value} ${load.unit}`;
}

function describeTarget({ target, side }) {
  const amount = target.kind === 'time' ? formatClock(target.sec) : count(target.reps, 'rep');
  return amount + { both: '', each: ' each side', alternating: ', alternating' }[side];
}

// What to do and with what, for the player: "15 reps, 50 lb".
export const describeDose = (item, block) =>
  [usesTarget(block) ? describeTarget(item) : '', describeLoad(item.load)].filter(Boolean).join(', ');

export const labelOfBlock = ({ type }) => BLOCK_TYPES.find(({ value }) => value === type).label;

export function describeItem(item, block) {
  const sideOnly = { both: '', each: 'each side', alternating: 'alternating' }[item.side];
  const parts = [
    usesTarget(block) ? describeTarget(item) : sideOnly,
    describeLoad(item.load),
    usesSlots(block) ? formatClock(item.slotSec) : '',
  ].filter(Boolean);
  return parts.join(' · ') || 'no weight';
}

// A workout follows the library while the exercise is there. History doesn't.
export const itemName = ({ exerciseId, exerciseName }, exercises) =>
  exercises.find(({ id }) => id === exerciseId)?.name ?? exerciseName;

export const isDeletedFromLibrary = ({ exerciseId }, exercises) =>
  !exercises.some(({ id, deletedAt }) => id === exerciseId && deletedAt === null);

// Checking what comes from a file

const isTarget = (target) => isObject(target) && (
  (target.kind === 'reps' && isWhole(LIMITS.reps)(target.reps)) ||
  (target.kind === 'time' && isSeconds(target.sec)));

export const isWeight = (value) =>
  Number.isFinite(value) && value >= LIMITS.weight.min && value <= LIMITS.weight.max;

export const isLoad = (load) => isObject(load) && (
  load.kind === 'none' ||
  (load.kind === 'band' && typeof load.label === 'string') ||
  (load.kind === 'kettlebell' && [1, 2].includes(load.count) && isWeight(load.value) && ['lb', 'kg'].includes(load.unit)));

const isItem = (block) => (item) => isObject(item) &&
  isText(item.exerciseId) && isText(item.exerciseName) && isLoad(item.load) && isOneOf(SIDES)(item.side) &&
  (!usesTarget(block) || isTarget(item.target)) &&
  (!usesSlots(block) || isSeconds(item.slotSec));

function isBlock(block) {
  if (!isObject(block) || !isText(block.id) || !isOneOf(BLOCK_TYPES)(block.type)) return false;
  if (block.type === 'circuit' && !isOneOf(PACES)(block.pace)) return false;
  const { items } = block;
  return Object.entries(kindOf(block).checks).every(([name, check]) => check(block[name])) &&
    Array.isArray(items) && items.every(isItem(block)) && (items.length <= 1 || !holdsOneMovement(block));
}

// True when the site can show, edit and run these blocks.
export const areBlocks = (blocks) =>
  Array.isArray(blocks) && blocks.every(isBlock) && new Set(blocks.map(({ id }) => id)).size === blocks.length;
