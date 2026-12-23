// Starting a workout or a row, and what to do with one that was never finished.
import { formatClock } from '../core/format.js';
import { pieceName } from '../core/rowing.js';
import { button, make } from '../dom.js';
import { go } from '../router.js';
import { trySave } from './parts.js';

// The banner for an unfinished workout or row. onGone runs after it was discarded.
export function unfinishedBanner(store, live, onGone) {
  const { plan, piece } = live.current();
  const { isOver, totalMs } = live.state();
  const isRow = live.isRow();
  const noun = isRow ? 'row' : 'workout';
  const name = isRow ? `Row, ${pieceName(piece)}` : plan.name || 'Your workout';
  const problem = make('div');
  const place = make('div', { class: 'panel', role: 'group', 'aria-label': `Unfinished ${noun}` });

  function offer() {
    place.replaceChildren(
      make('h2', {}, isOver ? 'Not saved yet' : `Unfinished ${noun}`),
      make('p', {}, `${name}, ${isOver ? '' : 'stopped at '}${formatClock(Math.floor(totalMs / 1000))}.`),
      ...(isOver
        ? [button('Check and save', () => go(live.route()))]
        : [
          button('Resume', () => {
            live.resume();
            go('play');
          }),
          // Nothing was rowed if it was still counting down.
          ...(isRow && totalMs === 0 ? [] : [button('Save what I did', () => {
            live.end();
            go(live.route());
          }, 'button secondary')]),
        ]),
      button('Discard', confirm, 'button danger'),
      problem);
  }
  function confirm() {
    place.replaceChildren(
      make('p', {}, `Throw this ${noun} away? It won't be in your history, and you can't undo this.`),
      button('Yes, discard it', () => trySave(store, problem, async () => {
        await live.discard();
        await onGone();
      }), 'button danger'),
      button('No, keep it', offer, 'button secondary'),
      problem);
  }
  offer();
  return place;
}

// Must be called from a tap, which also turns the sound on. `place` shows what
// went wrong, or the unfinished workout that has to be dealt with first.
export const startWorkout = (store, live, place, details) => begin(store, live, place, () => live.start(details));
export const startRow = (store, live, place, piece) => begin(store, live, place, () => live.startRow(piece));

function begin(store, live, place, start) {
  return trySave(store, place, async () => {
    if (await start()) {
      go('play');
      return;
    }
    place.replaceChildren(
      make('p', { class: 'banner', role: 'status' }, `Finish or discard this ${live.isRow() ? 'row' : 'workout'} before you start another.`),
      unfinishedBanner(store, live, () => place.replaceChildren()));
    place.scrollIntoView({ block: 'center' });
  });
}
