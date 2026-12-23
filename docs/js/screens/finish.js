// After a workout: everything is filled in as done, to correct where needed.
import { formatClock } from '../core/format.js';
import { cleanWorkout } from '../core/workout.js';
import { button, make } from '../dom.js';
import { goInstead } from '../router.js';
import { title, trySave } from './parts.js';
import { resultFields, showWrongField } from './result-fields.js';

const SAVE_NOTE_MS = 500;

export const finishScreen = (store, drafts, live) => async () => {
  const active = await live.open();
  if (live.route() !== 'finish') {
    goInstead(live.route());
    return { tabs: false, content: '' };
  }
  const { plan } = active;
  const { totalMs, isComplete } = live.state();
  let review = live.review();
  let isGone = false;
  let waiting = null;
  const keep = () => {
    clearTimeout(waiting);
    if (!isGone) live.saveReview(review);
  };
  const fields = resultFields({
    plan, review,
    onchange(changed, isTyping) {
      review = changed;
      clearTimeout(waiting);
      if (isTyping) waiting = setTimeout(keep, SAVE_NOTE_MS);
      else keep();
    },
  });

  // A workout that was started without saving it.
  const offerArea = make('div');
  async function offerWorkout() {
    if (live.current().isSaved) return;
    const saved = (await store.readWorkouts()).find(({ id, deletedAt }) => id === active.workoutId && deletedAt === null);
    const problem = make('div');
    const nameProblem = make('p', { id: 'name-problem', class: 'field-problem', role: 'alert' });
    const name = make('input', { id: 'workout-name', type: 'text', autocomplete: 'off', maxlength: '80', 'aria-describedby': 'name-problem' });
    name.value = plan.name;
    let busy = false;
    const saveWorkout = async () => {
      if (busy) return;
      if (name.value.trim() === '') {
        nameProblem.textContent = 'Enter a name.';
        name.setAttribute('aria-invalid', 'true');
        name.focus();
        return;
      }
      busy = true;
      await trySave(store, problem, async () => {
        const workout = cleanWorkout({ ...plan, name: name.value });
        const draft = drafts.read(saved ?? null);
        const kept = saved ? await store.changeWorkout(saved.id, workout) : await store.addWorkout(workout);
        // Names may have followed the library, so only the plan itself counts.
        if (draft && JSON.stringify(cleanWorkout(draft).blocks.map(withoutNames)) === JSON.stringify(workout.blocks.map(withoutNames))) {
          drafts.drop(saved ?? null);
        }
        await live.noteWorkoutSaved(kept.id, kept.name);
        offerArea.replaceChildren(make('p', { class: 'banner', role: 'status' }, `Saved “${kept.name}” to your workouts.`));
      });
      busy = false;
    };
    offerArea.replaceChildren(make('section', {},
      make('h2', {}, saved ? 'Keep the changed workout?' : 'Do this workout again?'),
      make('p', { class: 'muted' }, saved ? 'You played it with changes that are not saved yet.' : 'Save it to your workouts to use it again.'),
      make('label', { class: 'field', for: 'workout-name' }, 'Name'), name, nameProblem,
      button(saved ? 'Save the changes' : 'Save to my workouts', saveWorkout, 'button secondary'),
      problem));
  }
  const withoutNames = ({ items, ...block }) => ({ ...block, items: items.map(({ exerciseName, ...item }) => item) });
  await offerWorkout();

  const problem = make('div');
  const discardArea = make('div');
  function offerDiscard() {
    discardArea.replaceChildren(button('Discard workout', () => {
      discardArea.replaceChildren(make('div', { class: 'problem', role: 'group', 'aria-label': 'Discard workout' },
        make('p', {}, "Throw this workout away? It won't be in your history, and you can't undo this."),
        button('Yes, discard it', () => leaveWith(async () => {
          await live.discard();
          return 'today';
        }), 'button danger'),
        button('No, keep it', offerDiscard, 'button secondary')));
    }, 'button danger'));
  }
  offerDiscard();

  let busy = false;
  async function leaveWith(action) {
    if (busy) return;
    busy = true;
    clearTimeout(waiting);
    await trySave(store, problem, async () => {
      const route = await action();
      isGone = true;
      goInstead(route);
    });
    busy = false;
  }
  const save = () => {
    if (showWrongField(root, ':not(#workout-name)')) return;
    leaveWith(async () => {
      keep();
      return `history/${(await live.finish()).id}`;
    });
  };

  const root = make('div', { class: 'with-action-bar' },
    title(isComplete ? 'Workout done' : 'Ended early'),
    make('p', { class: 'muted' }, plan.name || 'Workout without a name'),
    make('p', { class: 'result-time' }, formatClock(Math.floor(totalMs / 1000))),
    make('p', { class: 'muted' }, 'Everything you finished is filled in. Tap a movement to correct it, or just save.'),
    fields,
    offerArea,
    discardArea,
    problem,
    make('div', { class: 'action-bar' }, button('Save to history', save)));

  return {
    tabs: false,
    content: root,
    onLeave() {
      keep();
    },
  };
};
