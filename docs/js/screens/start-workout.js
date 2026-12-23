// Starting a workout, and what to do with one that was never finished.
import { formatClock } from '../core/format.js';
import { button, make } from '../dom.js';
import { go } from '../router.js';
import { trySave } from './parts.js';

// The banner for an unfinished workout. onGone runs after it was discarded.
export function unfinishedBanner(store, live, onGone) {
  const { plan } = live.current();
  const { isOver, totalMs } = live.state();
  const name = plan.name || 'Your workout';
  const problem = make('div');
  const place = make('div', { class: 'panel', role: 'group', 'aria-label': 'Unfinished workout' });

  function offer() {
    place.replaceChildren(
      make('h2', {}, isOver ? 'Not saved yet' : 'Unfinished workout'),
      make('p', {}, `${name}, ${isOver ? '' : 'stopped at '}${formatClock(Math.floor(totalMs / 1000))}.`),
      ...(isOver
        ? [button('Check and save', () => go('finish'))]
        : [
          button('Resume', () => {
            live.resume();
            go('play');
          }),
          button('Save what I did', () => {
            live.end();
            go('finish');
          }, 'button secondary'),
        ]),
      button('Discard', confirm, 'button danger'),
      problem);
  }
  function confirm() {
    place.replaceChildren(
      make('p', {}, "Throw this workout away? It won't be in your history, and you can't undo this."),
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
export function startWorkout(store, live, place, details) {
  return trySave(store, place, async () => {
    if (await live.start(details)) {
      go('play');
      return;
    }
    place.replaceChildren(
      make('p', { class: 'banner', role: 'status' }, 'Finish or discard this workout before you start another.'),
      unfinishedBanner(store, live, () => place.replaceChildren()));
    place.scrollIntoView({ block: 'center' });
  });
}
