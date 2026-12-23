// Builds a new workout, or changes a saved one.
import {
  BLOCK_TYPES, cleanWorkout, describeBlock, estimateSec, formatEstimate, holdsOneMovement, isReady, LIMITS, moveItem,
  newBlock, PACES, sharedSlotSec, usesSlots, withPace,
} from '../core/workout.js';
import { labelOf } from '../core/library.js';
import { button, make } from '../dom.js';
import { icon } from '../icons.js';
import { go, goBack, goInstead } from '../router.js';
import { dragToReorder } from './drag.js';
import { choiceField, countField, durationField } from './fields.js';
import { backButton, title, trySave, undoNotice } from './parts.js';
import { startWorkout } from './start-workout.js';
import { arrival, missingWorkout, openWorkout, picking } from './workout-edit.js';
import { workoutItem } from './workout-item.js';

const PACE_HINTS = {
  slots: 'Each movement gets its own time. Do the reps, then rest until it ends.',
  open: 'Go round the movements as often as you can until time is up.',
};

export const builderScreen = (store, drafts, live) => async ({ id }) => {
  const opened = await openWorkout(store, drafts, id);
  if (!opened) return missingWorkout();
  const { saved, original, hasDraft } = opened;
  let { workout } = opened;
  const exercises = await store.readExercises();
  const fromPicker = picking.returned;
  Object.assign(picking, { address: null, ids: [], returned: false });
  const { fromClaude } = arrival;
  arrival.fromClaude = false;

  const blockList = make('div', { class: 'blocks' });
  const addArea = make('div');
  const notice = make('div');
  const saveProblem = make('div');
  const estimate = make('span', { id: 'estimate', role: 'status' });
  const discardArea = make('div');
  const nameProblem = make('p', { id: 'name-problem', class: 'field-problem', role: 'alert' });
  let refreshers = [];
  let open = null; // the movement whose settings are showing: { blockId, index }
  const ui = { otherWeight: false };

  // Changing the workout

  const isChanged = () => JSON.stringify(cleanWorkout(workout)) !== JSON.stringify(cleanWorkout(original));
  // Every change ends in refresh() for the texts, or redraw() when controls
  // come, go or move.
  function change(changes) {
    workout = { ...workout, ...changes };
    notice.replaceChildren(); // Undo would also undo this change
    if (isChanged()) drafts.keep(saved, workout);
    else drafts.drop(saved);
  }
  const changeBlock = (index, changes) =>
    change({ blocks: workout.blocks.map((block, at) => (at === index ? { ...block, ...changes } : block)) });
  const changeItem = (blockIndex, index, changes) => changeBlock(blockIndex, {
    items: workout.blocks[blockIndex].items.map((item, at) => (at === index ? { ...item, ...changes } : item)),
  });
  // For a control that shows its own new value.
  const thenRefresh = (makeChange) => (...values) => {
    makeChange(...values);
    refresh();
  };

  function moveBlock(from, to, focus) {
    change({ blocks: moveItem(workout.blocks, from, to) });
    redraw(focus);
    blockList.children[to].scrollIntoView({ block: 'nearest' });
  }
  function moveMovement(blockIndex, from, to, focus) {
    const { id: blockId, items } = workout.blocks[blockIndex];
    changeBlock(blockIndex, { items: moveItem(items, from, to) });
    if (open?.blockId === blockId) {
      const order = moveItem(items.map((_, index) => index), from, to);
      open = { blockId, index: order.indexOf(open.index) };
    }
    redraw(focus);
  }
  function removeWithUndo(text, remove) {
    const before = workout;
    open = null;
    remove();
    redraw();
    undoNotice(store, notice, text, () => {
      change({ blocks: before.blocks });
      redraw();
    });
  }

  // Drawing

  const refresh = () => refreshers.forEach((update) => update());

  // Draws the blocks again and keeps the focus on the same control.
  function redraw(focus = document.activeElement?.dataset?.key) {
    refreshers = [showTotals];
    blockList.replaceChildren(...workout.blocks.map(blockCard));
    refresh();
    if (focus) blockList.querySelector(`[data-key="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  }

  function showTotals() {
    estimate.textContent = isReady(workout) ? formatEstimate(estimateSec(workout)) : 'Not finished yet';
    startButton.disabled = !isReady(workout);
    if (!isChanged()) discardArea.replaceChildren();
    else if (discardArea.children.length === 0) offerDiscard();
  }

  function moveButtons({ name, index, length, key, move, buttonClass, short }) {
    const one = (content, label, to, side) => make('button', {
      type: 'button', class: buttonClass, 'aria-label': `Move ${name} ${label}`, 'data-key': `${key}-${side}`,
      disabled: to < 0 || to >= length, onclick: () => move(index, to, side),
    }, content);
    return [one([icon('up'), short ? null : 'Up'], 'up', index - 1, 'up'), one([icon('down'), short ? null : 'Down'], 'down', index + 1, 'down')];
  }

  function itemRow(blockIndex, list) {
    const { id: blockId, items } = workout.blocks[blockIndex];
    return (item, index) => {
      const key = `${blockId}-${index}`;
      const isOpen = open?.blockId === blockId && open.index === index;
      const read = () => ({ block: workout.blocks[blockIndex], item: workout.blocks[blockIndex].items[index] });
      const name = item.exerciseName;
      const changeThis = (changes) => changeItem(blockIndex, index, changes);
      const { row, handle, refresh: refreshItem } = workoutItem({
        read, exercises, isOpen, ui, key,
        toggle: () => {
          open = isOpen ? null : { blockId, index };
          ui.otherWeight = false;
          redraw(key);
        },
        change: thenRefresh(changeThis),
        changeAndRedraw: (changes) => {
          changeThis(changes);
          redraw();
        },
        actions: [
          ...moveButtons({
            name, index, length: items.length, key, buttonClass: 'small-button',
            move: (from, to, side) => moveMovement(blockIndex, from, to, `${blockId}-${to}-${side}`),
          }),
          make('button', {
            type: 'button', class: 'small-button danger', 'aria-label': `Remove ${name}`,
            onclick: () => removeWithUndo(`Removed ${name}.`, () =>
              changeBlock(blockIndex, { items: workout.blocks[blockIndex].items.filter((_, at) => at !== index) })),
          }, 'Remove'),
        ],
      });
      dragToReorder({ handle, row, list, onMove: (from, to) => moveMovement(blockIndex, from, to) });
      refreshers.push(refreshItem);
      return row;
    };
  }

  function blockSettings(block, index) {
    const key = (field) => `${block.id}-${field}`;
    const set = (field) => thenRefresh((value) => changeBlock(index, { [field]: value }));
    const count = (label, field, limits) =>
      countField({ label, value: block[field], limits, key: key(field), onchange: set(field) });
    const time = (label, field, canBeNone = false) =>
      durationField({ label, value: block[field], canBeNone, key: key(field), onchange: set(field) });
    if (block.type === 'reps') return [count('Sets', 'sets', LIMITS.sets), time('Rest between sets', 'restSec', true)];
    if (block.type === 'timed') return [time('Work', 'workSec'), time('Rest', 'restSec', true), count('Rounds', 'rounds', LIMITS.rounds)];
    if (block.type === 'forTime') return [count('Rounds', 'rounds', LIMITS.rounds)];
    return [
      choiceField({
        label: 'Pace', options: PACES, value: block.pace, key: key('pace'),
        onchange: (pace) => {
          changeBlock(index, withPace(workout.blocks[index], pace));
          redraw();
        },
      }),
      make('p', { class: 'muted hint' }, PACE_HINTS[block.pace]),
      usesSlots(block) && block.items.length > 0 ? durationField({
        label: 'Time per movement', value: sharedSlotSec(block), key: key('slots'),
        onchange: (slotSec) => {
          changeBlock(index, { items: workout.blocks[index].items.map((item) => ({ ...item, slotSec })) });
          redraw();
        },
      }) : null,
      usesSlots(block) ? count('Rounds per set', 'roundsPerSet', LIMITS.rounds) : time('Time on', 'onSec'),
      count('Sets', 'sets', LIMITS.sets),
      time('Break between sets', 'breakSec', true),
    ];
  }

  function blockCard(block, index) {
    const name = labelOf(BLOCK_TYPES, block.type);
    const summary = make('p', { class: 'muted block-summary' });
    refreshers.push(() => { summary.textContent = describeBlock(workout.blocks[index]); });
    const handle = make('span', { class: 'handle', 'aria-hidden': 'true' }, icon('grip'));
    const items = make('ul', { class: 'items' });
    items.append(...block.items.map(itemRow(index, items)));
    const isFull = holdsOneMovement(block) && block.items.length > 0;

    const card = make('section', { class: 'block', role: 'group', 'aria-label': `Block ${index + 1}: ${name}` },
      make('div', { class: 'block-head' },
        handle,
        make('h2', {}, name),
        moveButtons({
          name, index, length: workout.blocks.length, key: block.id, buttonClass: 'icon-button', short: true,
          move: (from, to, side) => moveBlock(from, to, `${block.id}-${side}`),
        }),
        make('button', {
          type: 'button', class: 'icon-button danger', 'aria-label': `Remove ${name}`,
          onclick: () => removeWithUndo(`Removed ${name}.`, () =>
            change({ blocks: workout.blocks.filter((each) => each.id !== block.id) })),
        }, icon('close'))),
      make('div', { class: 'block-body' },
        summary,
        items,
        block.items.length === 0 ? make('p', { class: 'note empty-block' }, 'Add at least one movement') : null,
        isFull ? null : button([icon('plus'), 'Add movement'], () => {
          if (!goToProblem()) go(`workouts/${id}/add?block=${encodeURIComponent(block.id)}`);
        }, 'button secondary'),
        blockSettings(block, index)));
    dragToReorder({
      handle, row: card, list: blockList,
      // Whole blocks are taller than the screen, so only their names show.
      onStart: () => {
        blockList.classList.add('compact');
        blockList.scrollIntoView({ block: 'center' });
      },
      onEnd: () => {
        blockList.classList.remove('compact');
        card.scrollIntoView({ block: 'nearest' });
      },
      onMove: (from, to) => moveBlock(from, to),
    });
    return card;
  }

  // Adding a block

  function showAddButton() {
    addArea.replaceChildren(button([icon('plus'), 'Add block'], () => {
      addArea.replaceChildren(make('div', { class: 'panel', role: 'group', 'aria-label': 'Add a block' },
        BLOCK_TYPES.map(({ value, label, hint }) => make('button', {
          type: 'button', class: 'block-choice',
          onclick: () => {
            change({ blocks: [...workout.blocks, newBlock(value, workout.blocks)] });
            showAddButton();
            redraw();
            blockList.lastElementChild.scrollIntoView({ block: 'center' });
          },
        }, make('span', { class: 'row-name' }, label), make('span', { class: 'row-detail' }, hint))),
        button('Cancel', showAddButton, 'button secondary')));
    }, 'button secondary'));
  }

  // Leaving

  const leave = () => (saved ? goBack('workouts') : goInstead('workouts'));

  function offerDiscard() {
    const ask = button('Discard changes', () => {
      discardArea.replaceChildren(make('div', { class: 'problem', role: 'group', 'aria-label': 'Discard changes' },
        make('p', {}, saved ? 'Go back to the saved workout? You can\'t undo this.' : 'Throw this workout away? You can\'t undo this.'),
        button('Yes, discard them', () => {
          drafts.drop(saved);
          leave();
        }, 'button danger'),
        button('Keep editing', offerDiscard, 'button secondary')));
    }, 'button secondary');
    discardArea.replaceChildren(ask);
  }

  // Moves to a field that holds something impossible, if there is one.
  function goToProblem() {
    const field = blockList.querySelector('[aria-invalid="true"]');
    field?.focus();
    field?.scrollIntoView({ block: 'center' });
    return Boolean(field);
  }

  let saving = false;
  async function save() {
    if (saving || goToProblem()) return;
    const isNamed = workout.name.trim() !== '';
    nameProblem.textContent = isNamed ? '' : 'Enter a name.';
    name.setAttribute('aria-invalid', !isNamed);
    if (!isNamed) {
      name.focus();
      name.scrollIntoView({ block: 'center' });
      return;
    }
    saving = true;
    await trySave(store, saveProblem, async () => {
      if (saved) await store.changeWorkout(id, workout);
      else await store.addWorkout(workout);
      drafts.drop(saved);
      leave();
    });
    saving = false;
  }

  // Starts the workout as it is here, saved or not. The draft stays.
  function start() {
    if (saving || goToProblem()) return;
    saving = true;
    startWorkout(store, live, saveProblem, {
      workout: cleanWorkout(workout), workoutId: saved?.id ?? null, isSaved: saved !== null && !isChanged(),
    }).finally(() => { saving = false; });
  }
  const startButton = button('Start', start, 'button secondary');

  const name = make('input', {
    id: 'workout-name', type: 'text', autocomplete: 'off', maxlength: '80', 'aria-describedby': 'name-problem',
    oninput: thenRefresh(() => change({ name: name.value })),
  });
  name.value = workout.name;
  const note = make('textarea', { id: 'workout-note', rows: '3', oninput: thenRefresh(() => change({ note: note.value })) });
  note.value = workout.note;

  showAddButton();
  redraw();

  return {
    tabs: false,
    keepScroll: fromPicker,
    content: make('div', { class: 'with-action-bar' },
      backButton('Workouts', 'workouts'),
      title(saved ? 'Edit workout' : 'New workout'),
      hasDraft && !fromPicker
        ? make('p', { class: 'banner', role: 'status' }, fromClaude
          ? 'Claude wrote this workout. Check it, then tap Save.'
          : 'These changes are from earlier and are not saved yet.') : null,
      make('label', { class: 'field', for: 'workout-name' }, 'Name'), name, nameProblem,
      blockList,
      addArea,
      make('label', { class: 'field', for: 'workout-note' }, 'Note (optional)'), note,
      discardArea,
      saveProblem,
      notice,
      make('div', { class: 'action-bar' }, estimate, startButton, button('Save', save))),
  };
};
