// After a row: what the monitor showed goes in here. Only the time is known.
import { formatTenths } from '../core/format.js';
import {
  averageRate, describeBest, formatRowTime, isGoodDistance, pieceName, RESISTANCES, ROW_LIMITS, splitOf, UNIT_CHOICES, whyNoBest,
} from '../core/rowing.js';
import { button, make } from '../dom.js';
import { goInstead } from '../router.js';
import { choiceField, optionalField } from './fields.js';
import { title, trySave } from './parts.js';

const SAVE_DELAY_MS = 500;

export const rowDoneScreen = (store, live) => async () => {
  await live.open();
  if (live.route() !== 'row/done') {
    goInstead(live.route());
    return { tabs: false, content: '' };
  }
  const rows = await store.readRows();
  let review = live.review();
  let isGone = false;
  let waiting = null;
  const keep = () => {
    clearTimeout(waiting);
    if (!isGone) live.saveReview(review);
  };
  function change(changes) {
    review = { ...review, ...changes };
    clearTimeout(waiting);
    waiting = setTimeout(keep, SAVE_DELAY_MS);
    showOutcome();
  }

  const outcome = make('div', { class: 'outcome', role: 'status' });
  function showOutcome() {
    const row = live.previewRow(review);
    const rate = averageRate(row);
    const reason = whyNoBest(row);
    outcome.replaceChildren(...[
      row.distanceMeters === null ? '' : `${formatTenths(splitOf(row))} per 500 m`,
      rate === null ? '' : `${rate} strokes per minute`,
      reason === 'noDistance' ? '' : describeBest(row, rows),
    ].filter(Boolean).map((text, index) => make('p', { class: index === 0 ? 'split' : undefined }, text)));
  }

  const isGood = (number) => (review.unit === null ? number > 0 : isGoodDistance(number, review.unit));
  const distance = optionalField({
    label: 'Distance', value: review.distance, inputmode: 'decimal', isGood,
    problem: 'Enter the distance the monitor shows.',
    onchange: (value) => change({ distance: value }),
    onbad: () => change({ distance: null }),
  });

  // Asked until it has been answered once, and remembered from then on.
  const unitArea = make('div');
  const unitProblem = make('p', { class: 'field-problem', role: 'alert' });
  function showUnit() {
    unitArea.replaceChildren(choiceField({
      label: 'Unit on the monitor', options: UNIT_CHOICES, value: review.unit, key: 'unit',
      onchange: (unit) => {
        unitProblem.textContent = '';
        change({ unit });
        distance.check();
        showUnit();
        unitArea.querySelector(`[data-key="unit-${unit}"]`).focus();
      },
    }));
  }
  showUnit();

  const wholeField = (label, name) => {
    const { min, max } = ROW_LIMITS[name];
    return optionalField({
      label, value: review[name], inputmode: 'numeric',
      isGood: (number) => Number.isInteger(number) && number >= min && number <= max,
      problem: `Enter a whole number from ${min} to ${max}.`,
      onchange: (value) => change({ [name]: value }),
      onbad: () => change({ [name]: null }),
    }).line;
  };

  // A second tap on the same level takes it back.
  const levelArea = make('div');
  function showLevel() {
    levelArea.replaceChildren(choiceField({
      label: 'Resistance level', options: RESISTANCES.map((value) => ({ value, label: String(value) })),
      value: review.resistance, key: 'level',
      onchange: (level) => {
        change({ resistance: level === review.resistance ? null : level });
        showLevel();
        levelArea.querySelector(`[data-key="level-${level}"]`).focus();
      },
    }));
    levelArea.firstChild.classList.add('levels');
  }
  showLevel();

  const note = make('textarea', { id: 'row-note', rows: '3', oninput: () => change({ note: note.value }) });
  note.value = review.note;

  const problem = make('div');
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

  const discardArea = make('div');
  function offerDiscard() {
    discardArea.replaceChildren(button('Discard row', () => {
      discardArea.replaceChildren(make('div', { class: 'problem', role: 'group', 'aria-label': 'Discard row' },
        make('p', {}, "Throw this row away? It won't be saved, and you can't undo this."),
        button('Yes, discard it', () => leaveWith(async () => {
          await live.discard();
          return 'today';
        }), 'button danger'),
        button('No, keep it', offerDiscard, 'button secondary')));
    }, 'button danger'));
  }
  offerDiscard();

  function save() {
    const wrong = root.querySelector('[aria-invalid="true"]');
    if (wrong) {
      wrong.focus();
      wrong.scrollIntoView({ block: 'center' });
      return;
    }
    if (review.distance !== null && review.unit === null) {
      unitProblem.textContent = 'Choose the unit that the monitor shows.';
      unitArea.querySelector('button').focus();
      unitArea.scrollIntoView({ block: 'center' });
      return;
    }
    leaveWith(async () => {
      keep();
      if (review.unit !== live.rowUnit()) await store.changeRowUnit(review.unit);
      return `row/${(await live.finish()).id}`;
    });
  }

  const { piece } = live.current();
  const root = make('div', { class: 'with-action-bar' },
    title(live.state().isComplete ? 'Row done' : 'Ended early'),
    make('p', { class: 'muted' }, pieceName(piece)),
    make('p', { class: 'result-time' }, formatRowTime(live.previewRow(review))),
    make('section', {},
      make('h2', {}, 'From the monitor'),
      make('p', { class: 'muted' }, 'Leave out what you don\'t know. Without a distance there is no split and no best.'),
      distance.line,
      unitArea,
      unitProblem,
      outcome),
    make('section', {},
      make('h2', {}, 'More, if you like'),
      wholeField('Count/min', 'strokeRate'),
      wholeField('Count (strokes)', 'strokes'),
      make('p', { class: 'muted' }, 'Count is for this row. Don\'t use Total count, which adds up all your rows.'),
      levelArea,
      make('label', { class: 'field', for: 'row-note' }, 'Note'), note),
    discardArea,
    problem,
    make('div', { class: 'action-bar' }, button('Save row', save)));
  showOutcome();

  return {
    tabs: false,
    content: root,
    onLeave: keep,
  };
};
