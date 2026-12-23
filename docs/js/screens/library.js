import { EQUIPMENT, findExercises, labelOf, LEVELS } from '../core/library.js';
import { button, make } from '../dom.js';
import { title, trySave } from './parts.js';

// Kept while the site is open, so coming back shows the same list.
const filters = { search: '', equipment: [], levels: [] };
let lastDeleted = null;

// The library offers to undo this the next time it opens.
export const offerUndo = (exercise) => { lastDeleted = exercise; };

const row = ({ id, name, level, equipment }) => make('li', {},
  make('a', { href: `#library/${id}` },
    make('span', { class: 'row-name' }, name),
    make('span', { class: 'row-detail' },
      make('span', { class: `level ${level}` }, labelOf(LEVELS, level)),
      equipment.map((item) => ` · ${labelOf(EQUIPMENT, item)}`).join(''))));

export const libraryScreen = (store) => async () => {
  let exercises = await store.readExercises();
  const count = make('p', { class: 'muted', role: 'status' });
  const results = make('div');
  const notice = make('div');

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
    Object.assign(filters, { search: '', equipment: [], levels: [] });
    search.value = '';
    showResults();
  }

  function showResults() {
    chips.forEach((update) => update());
    const found = findExercises(exercises, filters);
    count.textContent = found.length === 1 ? '1 movement' : `${found.length} movements`;
    if (found.length > 0) {
      results.replaceChildren(make('ul', { class: 'rows' }, found.map(row)));
      return;
    }
    const typed = filters.search.trim();
    results.replaceChildren(make('div', { class: 'empty' },
      make('p', {}, 'Nothing matches.'),
      button('Clear filters', clearFilters, 'button secondary'),
      typed ? make('a', { class: 'button', href: `#library/new?name=${encodeURIComponent(typed)}` }, `Add “${typed}” as my own`) : null));
  }

  function showUndo({ id, name }) {
    const undo = button('Undo', () => trySave(store, notice, async () => {
      await store.restoreExercise(id);
      exercises = await store.readExercises();
      showResults();
    }), 'link');
    notice.replaceChildren(make('p', { class: 'banner floating', role: 'status' }, `Deleted ${name}. `, undo));
  }

  showResults();
  if (lastDeleted) showUndo(lastDeleted);
  lastDeleted = null;

  return {
    keepScroll: true,
    content: make('div', {},
      make('header', { class: 'title-row' },
        title('Library'),
        make('a', { class: 'small-button', href: '#library/new' }, '+ Add')),
      notice,
      search,
      chipGroup('Equipment', EQUIPMENT, 'equipment'),
      chipGroup('Level', LEVELS, 'levels'),
      count,
      results),
  };
};
