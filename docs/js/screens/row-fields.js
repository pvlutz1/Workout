// What the rower's monitor showed, to type in after a row or to correct later.
import { formatTenths } from '../core/format.js';
import {
  averageRate, describeBest, isGoodDistance, RESISTANCES, ROW_LIMITS, splitOf, UNIT_CHOICES, whyNoBest,
} from '../core/rowing.js';
import { make } from '../dom.js';
import { choiceField, optionalField } from './fields.js';

// onchange gets the whole review after each change. outcome is shown below the
// distance.
export function rowFields({ review: first, outcome, onchange }) {
  let review = first;
  function change(changes) {
    review = { ...review, ...changes };
    onchange(review);
  }

  const isGood = (number) => (review.unit === null ? number > 0 : isGoodDistance(number, review.unit));
  const distance = optionalField({
    label: 'Distance', value: review.distance, inputmode: 'decimal', isGood,
    problem: 'Enter the distance the monitor shows.',
    onchange: (value) => change({ distance: value }),
    onbad: () => change({ distance: null }),
  });

  // Remembered once it is changed. Only a row left unfinished in a version
  // before 1.1.0 can still have no unit.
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

  return {
    cards: [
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
    ],
    // Asks for the unit if it is needed. Returns true when nothing is missing.
    checkUnit() {
      if (review.distance === null || review.unit !== null) return true;
      unitProblem.textContent = 'Choose the unit that the monitor shows.';
      unitArea.querySelector('button').focus();
      unitArea.scrollIntoView({ block: 'center' });
      return false;
    },
  };
}

// The split, the stroke rate and what the row means for the bests.
export function showRowOutcome(place, row, others) {
  const rate = averageRate(row);
  const reason = whyNoBest(row);
  place.replaceChildren(...[
    row.distanceMeters === null ? '' : `${formatTenths(splitOf(row))} per 500 m`,
    rate === null ? '' : `${rate} strokes per minute`,
    reason === 'noDistance' ? '' : describeBest(row, others),
  ].filter(Boolean).map((text, index) => make('p', { class: index === 0 ? 'split' : undefined }, text)));
}
