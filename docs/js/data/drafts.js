// Keeps a workout that is being edited, so that nothing is lost when iOS
// closes the site before Save. Drafts aren't saved data: they stay out of the
// database and out of backups.
import { areBlocks } from '../core/workout.js';

// Sites under the same github.io address share storage, hence the prefix.
const PREFIX = 'workout-site-draft-';

const isDraft = ({ workout }) =>
  typeof workout?.name === 'string' && typeof workout.note === 'string' && areBlocks(workout.blocks);

// Each method takes the saved workout being edited, or null for a new one.
export function createDrafts(storage) {
  const texts = new Map(); // used alone if the browser refuses to store them
  const keyOf = (saved) => PREFIX + (saved?.id ?? 'new');
  const attempt = (action) => {
    try {
      return action();
    } catch (error) {
      console.warn(error);
      return null;
    }
  };

  return {
    keep(saved, workout) {
      const text = JSON.stringify({ basedOn: saved?.updatedAt ?? null, workout });
      texts.set(keyOf(saved), text);
      attempt(() => storage.setItem(keyOf(saved), text));
    },

    drop(saved) {
      texts.delete(keyOf(saved));
      attempt(() => storage.removeItem(keyOf(saved)));
    },

    // Null when there is no draft, or the workout was saved again since.
    read(saved) {
      const text = texts.get(keyOf(saved)) ?? attempt(() => storage.getItem(keyOf(saved)));
      if (!text) return null;
      const draft = attempt(() => JSON.parse(text));
      const isCurrent = draft && isDraft(draft) && draft.basedOn === (saved?.updatedAt ?? null);
      return isCurrent ? draft.workout : null;
    },
  };
}
