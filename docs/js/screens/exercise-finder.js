// The search box, filters and results that the library and the picker share.
import { EQUIPMENT, findExercises, labelOf, LEVELS } from '../core/library.js';
import { button, make } from '../dom.js';

export const emptyFilters = () => ({ search: '', equipment: [], levels: [] });

export const exerciseLines = ({ name, level, equipment }) => [
  make('span', { class: 'row-name' }, name),
  make('span', { class: 'row-detail' },
    make('span', { class: `level ${level}` }, labelOf(LEVELS, level)),
    equipment.map((item) => ` · ${labelOf(EQUIPMENT, item)}`).join('')),
];

// filters is changed in place, so the caller can keep it. row makes one line
// of the results, and addOptions goes on the address of the "Add" link.
export function exerciseFinder({ exercises, filters, row, addOptions = '' }) {
  let list = exercises;
  const count = make('p', { class: 'muted', role: 'status' });
  const results = make('div');

  const search = make('input', {
    type: 'search', placeholder: 'Search by name', 'aria-label': 'Search by name',
    autocomplete: 'off', autocorrect: 'off', enterkeyhint: 'search',
    oninput: () => {
      filters.search = search.value;
      showResults();
    },
    onkeydown: (event) => {
      if (event.key === 'Enter') search.blur(); // puts the keyboard away
    },
  });
  search.value = filters.search;

  const chips = [];
  const chipGroup = (name, options, field) => make('fieldset', { class: 'chips' },
    make('legend', { class: 'visually-hidden' }, name),
    options.map(({ value, label }) => {
      const chip = button(label, () => {
        filters[field] = filters[field].includes(value)
          ? filters[field].filter((item) => item !== value)
          : [...filters[field], value];
        showResults();
      }, 'chip');
      chips.push(() => chip.setAttribute('aria-pressed', filters[field].includes(value)));
      return chip;
    }));

  function clearFilters() {
    Object.assign(filters, emptyFilters());
    search.value = '';
    showResults();
  }

  function showResults() {
    chips.forEach((update) => update());
    const found = findExercises(list, filters);
    count.textContent = found.length === 1 ? '1 movement' : `${found.length} movements`;
    if (found.length > 0) {
      results.replaceChildren(make('ul', { class: 'rows' }, found.map(row)));
      return;
    }
    const typed = filters.search.trim();
    results.replaceChildren(make('div', { class: 'empty' },
      make('p', {}, 'Nothing matches.'),
      button('Clear filters', clearFilters, 'button secondary'),
      typed ? make('a', { class: 'button', href: `#library/new?name=${encodeURIComponent(typed)}${addOptions}` }, `Add “${typed}” as my own`) : null));
  }

  const parts = [search, chipGroup('Equipment', EQUIPMENT, 'equipment'), chipGroup('Level', LEVELS, 'levels'), count, results];
  showResults();
  return {
    parts,
    update(changed) {
      list = changed;
      showResults();
    },
  };
}
