// Rules for the exercise library (SPEC.md sections 3.2 and 4).
export const LEVELS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'expert', label: 'Expert' },
];
export const EQUIPMENT = [
  { value: 'kettlebell', label: 'Kettlebell' },
  { value: 'bodyweight', label: 'Bodyweight' },
  { value: 'pull-up-bar', label: 'Pull-up bar' },
  { value: 'band', label: 'Band' },
];
export const SIDES = [
  { value: 'both', label: 'Both sides together' },
  { value: 'each', label: 'Each side in turn' },
  { value: 'alternating', label: 'Alternating sides' },
];

const STARTER_FIELDS = ['starterId', 'name', 'level', 'equipment', 'muscles', 'instructions', 'side'];

export const labelOf = (options, value) => options.find((option) => option.value === value)?.label ?? value;

// "Pull-Up", "pull up" and "farmer’s" match however they are typed.
export const simplify = (text) => text
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f'’]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();
export const squeeze = (text) => simplify(text).replaceAll(' ', '');

function matchesSearch(name, search) {
  const simple = simplify(name);
  return simplify(search).split(' ').every((word) => simple.includes(word)) || squeeze(name).includes(squeeze(search));
}

export function findExercises(exercises, { search = '', equipment = [], levels = [], deleted = false }) {
  return exercises
    .filter((exercise) => (exercise.deletedAt !== null) === deleted)
    .filter((exercise) => levels.length === 0 || levels.includes(exercise.level))
    .filter((exercise) => equipment.length === 0 || equipment.some((item) => exercise.equipment.includes(item)))
    .filter((exercise) => matchesSearch(exercise.name, search))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

export function findSameName(exercises, name, exceptId) {
  const wanted = squeeze(name);
  if (!wanted) return undefined;
  return exercises.find((exercise) =>
    exercise.id !== exceptId && exercise.deletedAt === null && squeeze(exercise.name) === wanted);
}

const splitText = (text, separator) =>
  [...new Set(text.split(separator).map((part) => part.trim()).filter(Boolean))];

export function readExerciseForm({ name, level, equipment, side, muscles, instructions }) {
  const fields = {
    name: name.trim().replace(/\s+/g, ' '),
    level,
    equipment,
    side,
    muscles: splitText(muscles.toLowerCase(), ','),
    instructions: splitText(instructions, '\n'),
  };
  const problems = {};
  if (!fields.name) problems.name = 'Enter a name.';
  if (!level) problems.level = 'Choose a level.';
  return { fields, problems };
}

export function createExercise(fields, id, now) {
  return { ...fields, id, source: 'mine', starterId: null, editedByMe: true, createdAt: now, updatedAt: now, deletedAt: null };
}

export const changeExercise = (exercise, fields, now) => ({ ...exercise, ...fields, editedByMe: true, updatedAt: now });
export const deleteExercise = (exercise, now) => ({ ...exercise, deletedAt: now, updatedAt: now });
export const restoreExercise = (exercise, now) => ({ ...exercise, deletedAt: null, updatedAt: now });

const isStarterAsDelivered = ({ source, editedByMe, deletedAt }) =>
  source === 'starter' && !editedByMe && deletedAt === null;

// True until the owner edits, deletes or restores a starting exercise.
export const isUntouched = (exercise) =>
  isStarterAsDelivered(exercise) && exercise.updatedAt === exercise.createdAt;

// The records to save so that the library has the latest starting exercises,
// without overwriting anything the owner edited or deleted.
export function planStarterUpdate(exercises, starters, starterDate) {
  const saved = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  return starters
    .filter((starter) => {
      const current = saved.get(starter.id);
      if (!current) return true;
      return isStarterAsDelivered(current) && current.createdAt < starterDate &&
        STARTER_FIELDS.some((field) => JSON.stringify(current[field]) !== JSON.stringify(starter[field]));
    })
    .map((starter) => ({
      ...starter, source: 'starter', editedByMe: false, createdAt: starterDate, updatedAt: starterDate, deletedAt: null,
    }));
}
