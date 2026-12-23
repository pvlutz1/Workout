// Builds docs/js/data/starter-library.js from tools/library-list.mjs and the
// public-domain text of github.com/yuhonas/free-exercise-db.
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { LIBRARY_DATE, LIBRARY_LIST } from './library-list.mjs';

// A fixed version of the source, so a rebuild changes only what the list changes.
const SOURCE_VERSION = 'a304abf2afcf2d2e89db658431f2a1ae52b5ebf1';
const SOURCE_URL = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${SOURCE_VERSION}/dist/exercises.json`;
const OUTPUT = fileURLToPath(new URL('../docs/js/data/starter-library.js', import.meta.url));

// Sentences that only make sense on the source's own site.
const FILLER = /\bcalories\b|\brepeat\b.*\b(recommended|prescribed)\b/i;

const slug = (name) => name.toLowerCase().replaceAll("'", '').replace(/[^a-z0-9]+/g, '-');

// The same name always gives the same UUID, so an exercise in a backup is
// recognized on another phone.
function stableId(starterId) {
  const bytes = createHash('sha1').update(`workout-site:${starterId}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

function cleanStep(step) {
  return step
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !FILLER.test(sentence))
    .join(' ')
    .trim();
}

function correct(steps, { name, fix = [] }) {
  let text = steps.join('\n');
  for (const [wrong, right] of fix) {
    if (!text.includes(wrong)) throw new Error(`${name}: the source no longer says "${wrong}"`);
    text = text.replaceAll(wrong, right);
  }
  return text.split('\n');
}

export function buildLibrary(list, source) {
  return list.map((entry) => {
    const { name, level, equipment, side, from } = entry;
    const original = from ? source.find((exercise) => exercise.name === from) : null;
    if (from && !original) throw new Error(`${name}: the source has no "${from}"`);
    const starterId = slug(name);
    return {
      id: stableId(starterId),
      starterId,
      name,
      level,
      equipment,
      muscles: entry.muscles ?? [...original.primaryMuscles, ...original.secondaryMuscles],
      instructions: entry.instructions ?? correct(original.instructions, entry).map(cleanStep).filter(Boolean),
      side,
    };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const response = await fetch(SOURCE_URL);
  if (!response.ok) throw new Error(`Couldn't download the source: ${response.status}`);
  const library = buildLibrary(LIBRARY_LIST, await response.json());
  await writeFile(OUTPUT, `// Made by tools/build-library.mjs. Don't edit by hand.
// Text from github.com/yuhonas/free-exercise-db (public domain) and our own.

// Exercises the owner hasn't touched carry this date, so real edits are newer.
export const STARTER_DATE = '${LIBRARY_DATE}';

export const STARTER_LIBRARY = ${JSON.stringify(library, null, 2)};
`);
  console.log(`Wrote ${library.length} movements.`);
}
