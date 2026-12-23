// The numbers of a finished workout, to correct: right after it, and later from
// the history.
import { labelOf } from '../core/library.js';
import {
  describeEntries, describeOutcome, EFFORTS, hasEntries, RESULT_LIMITS,
} from '../core/results.js';
import { BLOCK_TYPES, describeLoad, LIMITS } from '../core/workout.js';
import { make } from '../dom.js';
import { icon } from '../icons.js';
import { choiceField, countField, durationField, timeField } from './fields.js';
import { LOADS } from './workout-item.js';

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

// onchange gets the whole review after each change. isTyping is true for the
// note, which changes with every letter. isSaved also allows the finish time to
// be corrected.
export function resultFields({ plan, review: first, isSaved = false, onchange }) {
  let review = first;
  const change = (changes, isTyping = false) => {
    review = { ...review, ...changes };
    onchange(review, isTyping);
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
    if (block.type === 'forTime') {
      return isSaved && result.finished ? [timeField({
        label: 'Finish time', value: result.totalSec,
        // The times of the rounds no longer add up, so they go.
        onchange: (totalSec) => { if (totalSec !== null) set({ totalSec, roundSecs: [] }); },
      })] : [];
    }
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

  const note = make('textarea', { id: 'session-note', rows: '3', oninput: () => change({ note: note.value }, true) });
  note.value = review.note;

  return [
    ...plan.blocks.map(blockCard),
    make('section', {}, effortArea,
      make('label', { class: 'field', for: 'session-note' }, 'Note (optional)'), note),
  ];
}

// Goes to the first number that is wrong. Returns false when there is none.
export function showWrongField(root, except = '') {
  const wrong = root.querySelector(`[aria-invalid="true"]${except}`);
  if (!wrong) return false;
  const hidden = wrong.closest('.item-settings[hidden]');
  if (hidden) hidden.previousSibling.firstChild.click();
  wrong.focus();
  wrong.scrollIntoView({ block: 'center' });
  return true;
}
