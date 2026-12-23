// After a workout: everything is filled in as done, to correct where needed.
import { labelOf } from '../core/library.js';
import {
  amountOf, describeEntries, describeOutcome, EFFORTS, hasEntries, RESULT_LIMITS,
} from '../core/results.js';
import { formatClock } from '../core/format.js';
import { BLOCK_TYPES, cleanWorkout, describeLoad, LIMITS } from '../core/workout.js';
import { button, make } from '../dom.js';
import { icon } from '../icons.js';
import { goInstead } from '../router.js';
import { choiceField, countField, durationField } from './fields.js';
import { title, trySave } from './parts.js';
import { LOADS } from './workout-item.js';

const SAVE_NOTE_MS = 500;

const sameLoad = (one, other) => describeLoad(one) === describeLoad(other);

// The weights to choose from, with the planned one if it is something else.
function loadSelect({ load, planned, onchange, ...properties }) {
  const known = LOADS.filter((option) => option.load).map((option) => option.load);
  const loads = [load, planned, ...known].filter((each, index, all) => all.findIndex((other) => sameLoad(each, other)) === index);
  const select = make('select', { ...properties, onchange: () => onchange(loads[Number(select.value)]) },
    loads.map((each, index) => make('option', { value: String(index) }, describeLoad(each) || 'No weight')));
  return select;
}

function loadField({ label, ...choice }) {
  const id = `load-${crypto.randomUUID()}`;
  return make('div', { class: 'setting' }, make('label', { for: id }, label), loadSelect({ id, ...choice }));
}

export const finishScreen = (store, drafts, live) => async () => {
  const active = await live.open();
  if (!active || !live.state().isOver) {
    goInstead(active ? 'play' : 'today');
    return { tabs: false, content: '' };
  }
  const { plan } = active;
  const { totalMs, isComplete } = live.state();
  let review = live.review();
  let isGone = false;
  const change = (changes) => {
    review = { ...review, ...changes };
    if (!isGone) live.saveReview(review);
  };
  const changeResult = (index, changes) =>
    change({ results: review.results.map((result, at) => (at === index ? { ...result, ...changes } : result)) });

  // A line that opens to show the numbers behind it.
  function movementRow(name, describe, fields) {
    const detail = make('span', { class: 'row-detail' });
    const settings = make('div', { class: 'item-settings', hidden: true });
    const refresh = () => { detail.textContent = describe(); };
    const redraw = () => {
      settings.replaceChildren(...fields({ refresh, redraw }));
      refresh();
    };
    refresh();
    const toggle = make('button', {
      type: 'button', class: 'item-toggle', 'aria-expanded': 'false',
      onclick: () => {
        if (settings.hidden) redraw();
        settings.hidden = !settings.hidden;
        toggle.setAttribute('aria-expanded', String(!settings.hidden));
      },
    }, make('span', { class: 'item-text' }, make('span', { class: 'row-name' }, name), detail), icon('open'));
    return make('li', { class: 'item' }, make('div', { class: 'item-head' }, toggle), settings);
  }

  function entryRows(block, index) {
    return block.items.map((item, itemIndex) => {
      const mine = () => review.results[index].entries
        .map((entry, at) => ({ entry, at }))
        .filter(({ entry }) => entry.itemIndex === itemIndex);
      const set = (matches, changes) => changeResult(index, {
        entries: review.results[index].entries.map((entry, at) => (matches(entry, at) ? { ...entry, ...changes } : entry)),
      });
      const isTime = item.target.kind === 'time';
      return movementRow(item.exerciseName,
        () => describeEntries(mine().map(({ entry }) => entry), item.side),
        ({ refresh, redraw }) => [
          loadField({
            label: 'Weight, all sets', load: mine()[0].entry.load, planned: item.load,
            onchange: (load) => {
              set((entry) => entry.itemIndex === itemIndex, { load });
              redraw();
            },
          }),
          ...mine().map(({ entry, at }) => {
            const label = `Set ${entry.set + 1}${block.roundsPerSet > 1 ? `, round ${entry.round + 1}` : ''}`;
            const only = (_, position) => position === at;
            const setAmount = (field) => (value) => {
              set(only, { [field]: value });
              refresh();
            };
            // The weight of one set stands on the same line as its reps.
            const hasWeight = mine().length > 1 && entry.load.kind !== 'none';
            const line = isTime
              ? durationField({ label: hasWeight ? label : `${label}, time`, value: entry.sec, canBeNone: true, onchange: setAmount('sec') })
              : countField({ label: hasWeight ? label : `${label}, reps`, value: entry.reps, limits: RESULT_LIMITS.amount, onchange: setAmount('reps') });
            if (hasWeight) {
              line.classList.add('set-line');
              line.firstChild.after(loadSelect({
                'aria-label': `${label}, weight`, load: entry.load, planned: item.load,
                onchange: (load) => {
                  set(only, { load });
                  refresh();
                },
              }));
            }
            return line;
          }),
        ]);
    });
  }

  // Weights of a block that is logged as a whole.
  const loadRows = (block, index) => block.items.map((item, itemIndex) => movementRow(item.exerciseName,
    () => describeLoad(review.results[index].loads[itemIndex]) || 'No weight',
    ({ refresh }) => [loadField({
      label: 'Weight', load: review.results[index].loads[itemIndex], planned: item.load,
      onchange: (load) => {
        changeResult(index, { loads: review.results[index].loads.map((each, at) => (at === itemIndex ? load : each)) });
        refresh();
      },
    })]));

  function outcomeFields(block, index, refresh) {
    const result = review.results[index];
    const set = (changes) => {
      changeResult(index, changes);
      refresh();
    };
    if (block.type === 'timed') {
      return [
        countField({ label: 'Rounds done', value: result.intervals, limits: { min: 0, max: block.rounds }, onchange: (intervals) => set({ intervals }) }),
        countField({ label: 'Total reps (optional)', value: result.reps ?? 0, limits: { min: 0, max: 9999 }, onchange: (reps) => set({ reps: reps || null }) }),
      ];
    }
    if (block.type === 'forTime') return [];
    return result.sets.flatMap((_, at) => {
      const field = (name) => (value) =>
        set({ sets: review.results[index].sets.map((each, position) => (position === at ? { ...each, [name]: value } : each)) });
      return [
        countField({ label: `Set ${at + 1}, full rounds`, value: result.sets[at].rounds, limits: { min: 0, max: LIMITS.rounds.max }, onchange: field('rounds') }),
        countField({ label: `Set ${at + 1}, extra reps`, value: result.sets[at].extraReps, limits: RESULT_LIMITS.amount, onchange: field('extraReps') }),
      ];
    });
  }

  function blockCard(block, index) {
    const summary = make('p', { class: 'muted' });
    const refresh = () => { if (!hasEntries(block)) summary.textContent = describeOutcome(block, review.results[index]); };
    refresh();
    return make('section', {},
      make('h2', {}, labelOf(BLOCK_TYPES, block.type)),
      hasEntries(block) ? null : summary,
      hasEntries(block) ? null : outcomeFields(block, index, refresh),
      make('ul', { class: 'items' }, hasEntries(block) ? entryRows(block, index) : loadRows(block, index)));
  }

  // Effort can be taken back with a second tap on the same number.
  const effortArea = make('div');
  function showEffort() {
    effortArea.replaceChildren(choiceField({
      label: 'How hard was it? 1 is easy, 10 is all you had (optional)',
      options: EFFORTS.map((value) => ({ value, label: String(value) })),
      value: review.effort,
      key: 'effort',
      onchange: (effort) => {
        change({ effort: effort === review.effort ? null : effort });
        showEffort();
        effortArea.querySelector(`[data-key="effort-${effort}"]`).focus();
      },
    }));
    effortArea.firstChild.classList.add('effort');
  }
  showEffort();

  let waiting = null;
  const note = make('textarea', {
    id: 'session-note', rows: '3',
    oninput: () => {
      review = { ...review, note: note.value };
      clearTimeout(waiting);
      waiting = setTimeout(() => change({}), SAVE_NOTE_MS);
    },
  });
  note.value = review.note;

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
    const wrong = root.querySelector('[aria-invalid="true"]:not(#workout-name)');
    if (wrong) {
      const hidden = wrong.closest('.item-settings[hidden]');
      if (hidden) hidden.previousSibling.firstChild.click();
      wrong.focus();
      wrong.scrollIntoView({ block: 'center' });
      return;
    }
    leaveWith(async () => {
      change({});
      return `history/${(await live.finish()).id}`;
    });
  };

  const root = make('div', { class: 'with-action-bar' },
    title(isComplete ? 'Workout done' : 'Ended early'),
    make('p', { class: 'muted' }, plan.name || 'Workout without a name'),
    make('p', { class: 'result-time' }, formatClock(Math.floor(totalMs / 1000))),
    make('p', { class: 'muted' }, 'Everything you finished is filled in. Tap a movement to correct it, or just save.'),
    plan.blocks.map(blockCard),
    make('section', {}, effortArea,
      make('label', { class: 'field', for: 'session-note' }, 'Note (optional)'), note),
    offerArea,
    discardArea,
    problem,
    make('div', { class: 'action-bar' }, button('Save to history', save)));

  return {
    tabs: false,
    content: root,
    onLeave() {
      clearTimeout(waiting);
      if (!isGone) change({});
    },
  };
};
