// After a row: what the monitor showed goes in here. Only the time is known.
import { formatRowTime, pieceName } from '../core/rowing.js';
import { button, make } from '../dom.js';
import { goInstead } from '../router.js';
import { title, trySave } from './parts.js';
import { showWrongField } from './result-fields.js';
import { rowFields, showRowOutcome } from './row-fields.js';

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
  const outcome = make('div', { class: 'outcome', role: 'status' });
  const showOutcome = () => showRowOutcome(outcome, live.previewRow(review), rows);
  function change(changed) {
    review = changed;
    clearTimeout(waiting);
    waiting = setTimeout(keep, SAVE_DELAY_MS);
    showOutcome();
  }

  const fields = rowFields({ review, outcome, onchange: change });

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
    if (showWrongField(root) || !fields.checkUnit()) return;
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
    fields.cards,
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
