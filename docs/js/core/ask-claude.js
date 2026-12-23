// Workouts written by Claude: the request the owner copies into the Claude
// app, and reading the answer they paste back (SPEC.md section 3.9).
import { EQUIPMENT, findExercises, findSameName, labelOf, LEVELS, simplify, squeeze } from './library.js';
import { areBlocks, cleanWorkout, LIMITS } from './workout.js';

const MAX_LENGTH = 200_000;
const MAX_NAME = 80;
const MAX_SIMILAR = 5;

export class AnswerError extends Error {
  constructor(code, where = '') {
    super(`${code} ${where}`.trim());
    this.code = code; // 'none', 'request' or 'unusable'
    this.where = where; // the part that is unusable, such as "block 2, Plank"
  }
}

// The request

// Not a real workout. Its name shows when the request itself is pasted back.
const EXAMPLE_NAME = 'Name of the workout';
const EXAMPLE = `{
  "name": "${EXAMPLE_NAME}",
  "note": "One or two sentences, or empty",
  "blocks": [
    {
      "type": "circuit", "pace": "slots", "sets": 5, "breakSec": 60, "roundsPerSet": 1,
      "items": [
        {
          "exercise": "Name from the list",
          "target": { "kind": "reps", "reps": 15 },
          "load": { "kind": "kettlebell", "count": 1, "value": 50, "unit": "lb" },
          "side": "both",
          "slotSec": 60
        },
        {
          "exercise": "Another name from the list",
          "target": { "kind": "time", "sec": 30 },
          "load": { "kind": "none" },
          "side": "both",
          "slotSec": 60
        }
      ]
    }
  ]
}`;

function listExercises(exercises) {
  const groups = new Map();
  for (const { name, level, equipment } of findExercises(exercises, {})) {
    const gear = EQUIPMENT.filter(({ value }) => equipment.includes(value)).map(({ label }) => label);
    const group = `${gear.join(' + ') || 'No equipment given'}, ${labelOf(LEVELS, level).toLowerCase()}`;
    groups.set(group, [...(groups.get(group) ?? []), name]);
  }
  return [...groups].map(([group, names]) => `- ${group}: ${names.join('; ')}`).sort().join('\n');
}

const range = ({ min, max }) => `${min} to ${max}`;

export const makeRequest = (exercises) => `Please write one workout for me. I will paste your answer into my workout website, so it must have the exact form described below.

What I want is at the end of this text or in the message I send with it. If I didn't say, ask me first.

MY EQUIPMENT
Two 25 lb and two 50 lb kettlebells, a pull-up bar and bands. Nothing else.

MY USUAL WORKOUT, unless I ask for something else
20 to 30 minutes. A circuit of 4 to 6 mostly compound movements, 5 to 20 reps each, for about 5 sets with a break between them.

MY EXERCISES
Use these names exactly as written. Use another exercise only if I ask for one that isn't here.
${listExercises(exercises)}

THE ANSWER
Give the whole workout as one JSON code block in this form:

\`\`\`json
${EXAMPLE}
\`\`\`

"blocks" is a list of one or more of these. Fill in every setting shown, with whole numbers. Times are in seconds.
- Circuit with a slot for each movement: "type": "circuit", "pace": "slots", "sets", "breakSec", "roundsPerSet". In its slot I do the reps, then rest until the slot ends. Each item needs its own "slotSec". One set lasts the sum of the slots times "roundsPerSet".
- Circuit at my own pace: "type": "circuit", "pace": "open", "sets", "breakSec", "onSec". I go round the movements until "onSec" is over.
- Sets of one movement: "type": "reps", "sets", "restSec". Exactly one item.
- Work and rest by the clock: "type": "timed", "workSec", "restSec", "rounds". Exactly one item, without "target".
- As fast as I can: "type": "forTime", "rounds".
There is no break after the last set or round. Count about 3 seconds per rep where no time is set.

Limits: sets and rounds ${range(LIMITS.sets)}, reps ${range(LIMITS.reps)}, breakSec and restSec ${range(LIMITS.rest)}, every other time ${range(LIMITS.seconds)}.

Each item has:
- "target": { "kind": "reps", "reps": 10 } or { "kind": "time", "sec": 30 }
- "load": { "kind": "none" }, or { "kind": "kettlebell", "count": 1 or 2, "value": weight of one bell, "unit": "lb" }, or { "kind": "band", "label": "color, or empty" }
- "side": "both" (both sides together), "each" (12 reps means 12 left and 12 right) or "alternating" (12 reps means 12 in total)
- "slotSec": only in a circuit with slots

WHAT I WANT
`;

// The answer

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const textOr = (value, other) => (typeof value === 'string' ? value : other);

// Where the object that opens at `start` closes, or -1. Skips quoted text.
function findEnd(text, start) {
  let depth = 0;
  let quoted = false;
  for (let index = start; index < text.length; index += 1) {
    const letter = text[index];
    if (quoted) {
      if (letter === '\\') index += 1;
      else if (letter === '"') quoted = false;
    } else if (letter === '"') quoted = true;
    else if (letter === '{') depth += 1;
    else if (letter === '}') {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
  }
  return -1;
}

function parseAt(text, start) {
  const end = findEnd(text, start);
  if (end < 0) return null;
  try {
    return { end, value: JSON.parse(text.slice(start, end)) };
  } catch {
    return null;
  }
}

// Everything in the text that looks like a workout.
function findWorkouts(text) {
  const found = [];
  const opening = /\{\s*"/g;
  for (let match = opening.exec(text); match; match = opening.exec(text)) {
    const parsed = parseAt(text, match.index);
    if (Array.isArray(parsed?.value.blocks) && parsed.value.blocks.length > 0) {
      found.push(parsed.value);
      opening.lastIndex = parsed.end;
    }
  }
  return found;
}

// Reports the first part that the site couldn't show or run.
function checkBlock(block, number) {
  const where = `block ${number}`;
  if (!isObject(block) || !Array.isArray(block.items) || !areBlocks([{ ...block, items: [] }])) {
    throw new AnswerError('unusable', where);
  }
  block.items.forEach((item, index) => {
    if (!areBlocks([{ ...block, items: [item] }])) {
      throw new AnswerError('unusable', `${where}, ${item.exerciseName || `movement ${index + 1}`}`);
    }
  });
  if (!areBlocks([block])) throw new AnswerError('unusable', where); // too many movements
}

// choices is a Map from names that aren't in the library to the id of the
// exercise to use instead. Returns { workout, missing }. The workout is null
// while names are missing.
export function readAnswer(pasted, exercises, choices = new Map()) {
  // Text copied from a web page can hold spaces that JSON doesn't allow.
  const text = pasted.length > MAX_LENGTH ? '' : pasted.replaceAll('\u00a0', ' ');
  const found = findWorkouts(text);
  const answer = found.filter(({ name }) => name !== EXAMPLE_NAME).at(-1);
  if (!answer) throw new AnswerError(found.length > 0 ? 'request' : 'none');

  const keyOf = (name) => squeeze(name) || name;
  const chosen = new Map([...choices].map(([name, id]) => [keyOf(name), id]));
  const missing = new Map();

  function readItem(item) {
    if (!isObject(item)) return {};
    const name = isText(item.exercise) ? item.exercise.trim() : '';
    const exercise = findSameName(exercises, name) ??
      exercises.find(({ id, deletedAt }) => deletedAt === null && id === chosen.get(keyOf(name)));
    if (name && !exercise && !missing.has(keyOf(name))) missing.set(keyOf(name), name);
    return {
      ...item,
      exerciseId: exercise?.id ?? 'missing',
      exerciseName: exercise?.name ?? name,
      side: item.side ?? exercise?.side ?? 'both',
    };
  }

  const blocks = answer.blocks.map((block, index) => (isObject(block)
    ? { ...block, id: `b${index + 1}`, items: Array.isArray(block.items) ? block.items.map(readItem) : null }
    : block));
  blocks.forEach((block, index) => checkBlock(block, index + 1));
  return {
    missing: [...missing.values()],
    workout: missing.size > 0 ? null : cleanWorkout({
      name: textOr(answer.name, '').trim().slice(0, MAX_NAME), note: textOr(answer.note, ''), blocks,
    }),
  };
}

// Exercises that share words with a name, the closest first.
export function similarExercises(name, exercises) {
  const wordsOf = (text) => new Set(simplify(text).split(' ').map((word) => word.replace(/s$/, ''))
    .filter((word) => word.length > 2 && word !== 'kettlebell' && word !== 'and'));
  const wanted = wordsOf(name);
  return findExercises(exercises, {})
    .map((exercise) => {
      const words = wordsOf(exercise.name);
      const shared = [...words].filter((word) => wanted.has(word)).length;
      return { exercise, score: shared === 0 ? 0 : shared / (words.size + wanted.size - shared) };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SIMILAR)
    .map(({ exercise }) => exercise);
}
