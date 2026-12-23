// One movement in the workout builder: a line that opens to show its settings.
import { SIDES } from '../core/library.js';
import {
  describeItem, isDeletedFromLibrary, isLongerThanSlot, isWeight, itemName, LIMITS, START_TARGETS, usesSlots, usesTarget,
} from '../core/workout.js';
import { make } from '../dom.js';
import { icon } from '../icons.js';
import { choiceField, countField, durationField, textField, weightField } from './fields.js';

const bells = (count, value) => ({ kind: 'kettlebell', count, value, unit: 'lb' });
export const LOADS = [
  { value: 'none', label: 'None', load: { kind: 'none' } },
  { value: '1x25', label: '25 lb', load: bells(1, 25) },
  { value: '2x25', label: '2 × 25 lb', load: bells(2, 25) },
  { value: '1x50', label: '50 lb', load: bells(1, 50) },
  { value: '2x50', label: '2 × 50 lb', load: bells(2, 50) },
  { value: 'band', label: 'Band', load: { kind: 'band', label: '' } },
  { value: 'other', label: 'Other' },
];

function choiceOf(load) {
  if (load.kind !== 'kettlebell') return load.kind;
  const { count, value, unit } = load;
  return LOADS.find((option) => option.value === `${count}x${value}` && unit === 'lb')?.value ?? 'other';
}

// change(fields) saves new settings, and changeAndRedraw also shows other
// controls. ui.otherWeight stays true while a weight of the owner's own is typed.
function loadFields(item, ui, { key, change, changeAndRedraw }) {
  const { load } = item;
  const isOther = load.kind === 'kettlebell' && (ui.otherWeight || choiceOf(load) === 'other');
  const parts = [choiceField({
    label: 'Weight', options: LOADS, value: isOther ? 'other' : choiceOf(load), key: `${key}-load`,
    onchange: (value) => {
      ui.otherWeight = value === 'other';
      const chosen = LOADS.find((option) => option.value === value).load;
      changeAndRedraw({ load: chosen ?? (load.kind === 'kettlebell' ? load : bells(1, 25)) });
    },
  })];
  if (load.kind === 'band') {
    parts.push(textField({
      label: 'Band color or name', value: load.label, key: `${key}-band`,
      onchange: (label) => change({ load: { kind: 'band', label } }),
    }));
  }
  if (isOther) {
    let current = load;
    const set = (fields) => {
      current = { ...current, ...fields };
      return { load: current };
    };
    parts.push(
      weightField({
        label: `Weight of each bell, ${load.unit}`, value: load.value, key: `${key}-weight`, isGood: isWeight,
        onchange: (value) => change(set({ value })),
      }),
      choiceField({
        label: 'Bells', options: [{ value: 1, label: 'One' }, { value: 2, label: 'Two' }], value: load.count, key: `${key}-bells`,
        onchange: (count) => changeAndRedraw(set({ count })),
      }));
  }
  return parts;
}

function targetFields({ target }, { key, change, changeAndRedraw }) {
  return [
    choiceField({
      label: 'Target', options: [{ value: 'reps', label: 'Reps' }, { value: 'time', label: 'Time' }], value: target.kind, key: `${key}-target`,
      onchange: (kind) => { if (kind !== target.kind) changeAndRedraw({ target: { ...START_TARGETS[kind] } }); },
    }),
    target.kind === 'reps'
      ? countField({
        label: 'Reps', value: target.reps, limits: LIMITS.reps, key: `${key}-reps`,
        onchange: (reps) => change({ target: { kind: 'reps', reps } }),
      })
      : durationField({
        label: 'Time', value: target.sec, key: `${key}-sec`,
        onchange: (sec) => change({ target: { kind: 'time', sec } }),
      }),
  ];
}

// read() gives the item and its block as they are now. The builder calls the
// returned refresh() after each change that doesn't redraw the screen.
export function workoutItem({ read, exercises, isOpen, ui, key, toggle, actions, change, changeAndRedraw }) {
  const { item, block } = read();
  const name = itemName(item, exercises);
  const detail = make('span', { class: 'row-detail' });
  const slotNote = make('p', { class: 'note', role: 'status' });
  const handle = make('span', { class: 'handle', 'aria-hidden': 'true' }, icon('grip'));

  function refresh() {
    const now = read();
    detail.textContent = describeItem(now.item, now.block);
    slotNote.textContent = isLongerThanSlot(now.item, now.block) ? 'This is longer than its slot.' : '';
  }
  refresh();

  const tools = { key, change, changeAndRedraw };
  const row = make('li', { class: 'item' },
    make('div', { class: 'item-head' },
      handle,
      make('button', {
        type: 'button', class: 'item-toggle', 'aria-expanded': String(isOpen), 'data-key': key, onclick: toggle,
      },
      make('span', { class: 'item-text' },
        make('span', { class: 'row-name' }, name),
        detail,
        isDeletedFromLibrary(item, exercises) ? make('span', { class: 'note row-extra' }, 'Deleted from library') : null),
      icon('open'))),
    slotNote,
    isOpen ? make('div', { class: 'item-settings', role: 'group', 'aria-label': `Settings for ${name}` },
      usesTarget(block) ? targetFields(item, tools) : null,
      loadFields(item, ui, tools),
      choiceField({
        label: 'Sides', options: SIDES, value: item.side, key: `${key}-side`, onchange: (side) => changeAndRedraw({ side }),
      }),
      usesSlots(block) ? durationField({
        label: 'Slot length', value: item.slotSec, key: `${key}-slot`, onchange: (slotSec) => change({ slotSec }),
      }) : null,
      make('div', { class: 'button-row' }, actions)) : null);
  return { row, handle, refresh };
}
