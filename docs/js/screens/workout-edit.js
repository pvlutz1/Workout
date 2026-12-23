// What the builder and the movement picker both need to know.
import { newWorkout } from '../core/workout.js';
import { make } from '../dom.js';
import { backButton, title } from './parts.js';

// Kept while the site is open. The picker can lead to the exercise form and
// back, and must not lose what was chosen.
export const picking = { address: null, ids: [], returned: false };

// Set by the screen that opens a workout from Claude, for the next builder.
export const arrival = { fromClaude: false };

// The workout in the address, with any changes that weren't saved. Null when
// there is no such workout.
export async function openWorkout(store, drafts, id) {
  const saved = id === 'new' ? null : (await store.readWorkouts()).find((workout) => workout.id === id && workout.deletedAt === null);
  if (saved === undefined) return null;
  const original = saved ?? newWorkout();
  const draft = drafts.read(saved);
  return { saved, original, workout: draft ?? original, hasDraft: draft !== null };
}

export const missingWorkout = () => ({
  content: make('div', {},
    backButton('Workouts', 'workouts'),
    title('Not saved here'),
    make('p', {}, "This workout isn't saved on this device.")),
});
