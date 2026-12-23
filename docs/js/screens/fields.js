// The controls of the workout builder.
import { formatClock, parseNumber } from '../core/format.js';
import { button, make } from '../dom.js';

const steps = (from, to, step) => Array.from({ length: (to - from) / step + 1 }, (_, index) => from + index * step);
const DURATIONS = [...steps(5, 60, 5), ...steps(75, 300, 15), ...steps(330, 600, 30), ...steps(660, 3600, 60)];

let lastId = 0;
const newId = () => `field-${lastId += 1}`;

// `key` lets the builder put the focus back after it draws the screen again.
const line = (id, label, control, problem) => make('div', { class: 'setting' },
  make('label', { for: id }, label), control, problem);

// A list to choose a time from. The iPhone's number keys have no colon.
// A value of null shows "Mixed".
export function durationField({ label, value, canBeNone = false, key, onchange }) {
  const id = newId();
  const values = new Set([...(canBeNone ? [0] : []), ...DURATIONS, ...(value === null ? [] : [value])]);
  const select = make('select', {
    id, 'data-key': key, onchange: () => onchange(Number(select.value)),
  },
  value === null ? make('option', { value: '', selected: true, disabled: true }, 'Mixed') : null,
  [...values].sort((a, b) => a - b).map((seconds) => make('option', {
    value: String(seconds), selected: seconds === value,
  }, seconds === 0 ? 'None' : formatClock(seconds))));
  return line(id, label, select);
}

// A number to type. onchange is called only with a number that `isGood`
// accepts. Anything else shows `problem`, marks the field and calls onbad. With
// isOptional, an empty field is good and gives null.
function numberInput({ id, value, key, inputmode, isGood, problem, onchange, onbad = () => {}, isOptional = false }) {
  const message = make('p', { id: `${id}-problem`, class: 'field-problem', role: 'alert' });
  const input = make('input', {
    id, type: 'text', inputmode, autocomplete: 'off', 'data-key': key, 'aria-describedby': message.id,
    onfocus: () => input.select(),
    oninput: () => check(),
  });
  input.value = value === null ? '' : String(value);
  function check() {
    const isEmpty = isOptional && input.value.trim() === '';
    const number = isEmpty ? null : parseNumber(input.value);
    const good = isEmpty || isGood(number);
    message.textContent = good ? '' : problem;
    input.setAttribute('aria-invalid', !good);
    if (good) onchange(number);
    else onbad();
  }
  return { input, message, check, set(number) { input.value = String(number); check(); } };
}

// A whole number with minus and plus buttons.
export function countField({ label, value, limits: { min, max }, key, onchange }) {
  const id = newId();
  let current = value;
  const { input, message, set } = numberInput({
    id, value, key, inputmode: 'numeric',
    isGood: (number) => Number.isInteger(number) && number >= min && number <= max,
    problem: `Enter a whole number from ${min} to ${max}.`,
    onchange: (number) => {
      current = number;
      onchange(number);
    },
  });
  const step = (sign, name, change) => {
    const stepButton = button(sign, () => set(Math.min(max, Math.max(min, current + change))), 'step');
    stepButton.setAttribute('aria-label', `${label}: ${name}`);
    return stepButton;
  };
  return line(id, label,
    make('span', { class: 'stepper' }, step('−', 'one less', -1), input, step('+', 'one more', 1)), message);
}

export function weightField({ label, value, key, isGood, onchange }) {
  const id = newId();
  const { input, message } = numberInput({
    id, value, key, inputmode: 'decimal', isGood, problem: 'Enter a weight from 0.5 to 1000.', onchange,
  });
  return line(id, label, input, message);
}

// A number that may be left out. Returns the line and a function that checks it
// again, for when what is allowed has changed.
export function optionalField({ label, ...options }) {
  const id = newId();
  const { input, message, check, set } = numberInput({ id, isOptional: true, ...options });
  return { line: line(id, label, input, message), check, set };
}

// Hours, minutes and seconds to type. An empty box is 0. onchange gets the
// seconds in all, or null while one of the boxes is wrong.
export function timeField({ label, value, onchange }) {
  const total = Math.round(value);
  const parts = [
    { name: 'Hours', max: 99, count: Math.floor(total / 3600), sec: 3600 },
    { name: 'Minutes', max: 599, count: Math.floor(total / 60) % 60, sec: 60 },
    { name: 'Seconds', max: 59, count: total % 60, sec: 1 },
  ];
  const report = () => onchange(parts.some(({ count }) => count === null)
    ? null : parts.reduce((sum, { count, sec }) => sum + count * sec, 0));
  return make('fieldset', {},
    make('legend', {}, label),
    make('div', { class: 'time-parts' }, parts.map((part) => {
      const id = newId();
      const change = (count) => {
        part.count = count;
        report();
      };
      const { input, message } = numberInput({
        id, value: total === 0 ? null : part.count, inputmode: 'numeric', isOptional: true,
        isGood: (number) => Number.isInteger(number) && number >= 0 && number <= part.max,
        problem: `Use 0 to ${part.max}.`,
        onchange: (number) => change(number ?? 0),
        onbad: () => change(null),
      });
      return make('div', {}, make('label', { for: id }, part.name), input, message);
    })));
}

export function textField({ label, value, key, onchange }) {
  const id = newId();
  const input = make('input', {
    id, type: 'text', autocomplete: 'off', autocapitalize: 'none', maxlength: '30', 'data-key': key,
    oninput: () => onchange(input.value.trim()),
  });
  input.value = value;
  return line(id, label, input);
}

// Buttons of which one is on. options is a list of { value, label }.
export function choiceField({ label, options, value, key, onchange }) {
  return make('fieldset', { class: 'chips' },
    make('legend', {}, label),
    options.map((option) => make('button', {
      type: 'button', class: 'chip', 'data-key': `${key}-${option.value}`,
      'aria-pressed': String(option.value === value), onclick: () => onchange(option.value),
    }, option.label)));
}
