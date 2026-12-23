// Plays the workout, or times the row. The whole screen takes the color of the phase, and the
// phase is also named in words (SPEC.md sections 3.4 and 3.10).
import { formatClock } from '../core/format.js';
import { describeRow } from '../core/rowing.js';
import { describeState, mainAction } from '../core/session.js';
import { button, make } from '../dom.js';
import { icon } from '../icons.js';
import { goInstead } from '../router.js';
import { trySave } from './parts.js';

const REDRAW_MS = 100;
const MAIN_WORDS = { blockStart: 'Start next block', roundDone: 'Round done', setDone: 'Set done', finish: 'Finish', stop: 'Stop' };
const SCREEN_WARNING = 'Your screen may turn off. In iPhone Settings, open Display & Brightness, then Auto-Lock, and choose Never. Change it back after your workout.';

// Only touches the page when the text is new, so screen readers stay quiet.
function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

export const playerScreen = (store, live) => async () => {
  const active = await live.open();
  if (live.route() !== 'play') {
    goInstead(live.route());
    return { tabs: false, content: '' };
  }
  const { plan, piece } = active;
  const steps = live.steps();
  const isRow = live.isRow();
  const noun = isRow ? 'row' : 'workout';
  const describe = (state) => (isRow ? describeRow(piece, steps, state, live.rowUnit()) : describeState(plan, steps, state));

  const phaseWord = make('p', { class: 'player-phase' });
  const where = make('p', { class: 'player-where' });
  const clock = make('p', { class: 'player-clock', role: 'timer' });
  const kicker = make('p', { class: 'player-kicker' }, 'Next');
  const movements = make('ul', { class: 'player-movements' });
  const hint = make('p', { class: 'player-hint' });
  const next = make('p', { class: 'player-next' });
  const spoken = make('p', { class: 'visually-hidden', role: 'status' });
  const screenWarning = make('p', { class: 'player-note', role: 'alert', hidden: true }, SCREEN_WARNING);
  const saveWarning = make('p', { class: 'player-note', role: 'alert', hidden: true },
    "Your progress isn't being saved right now. Keep the site open until you finish.");
  const soundNote = make('p', { class: 'player-note', hidden: true });
  const hiddenNote = make('p', { class: 'player-note', role: 'status', hidden: true });
  const total = make('p', { class: 'player-total' });
  const problem = make('div');

  const act = (action) => () => {
    action();
    hiddenNote.hidden = true;
    draw();
  };
  const control = (name, word, action, label) => make('button', {
    type: 'button', class: 'player-button', 'aria-label': label, onclick: act(action),
  }, icon(name), word);

  const mainButton = button('', act(live.main), 'player-button player-main');
  const pauseButton = control('pause', 'Pause', live.pause);
  const resumeButton = control('play', 'Resume', live.resume);
  resumeButton.classList.add('player-main');
  const endButton = button(`End ${noun}`, () => askToEnd(), 'player-button');
  const ask = make('div', { class: 'player-ask', role: 'group', 'aria-label': `End ${noun}`, hidden: true });

  function showAsk(text, ...choices) {
    ask.replaceChildren(make('p', { tabindex: '-1' }, text), ...choices);
    ask.hidden = false;
    ask.firstChild.focus();
    draw();
  }
  function closeAsk() {
    ask.hidden = true;
    draw();
  }
  function askToEnd() {
    if (isRow && live.state().totalMs === 0) { // nothing was rowed yet
      askToDiscard();
      return;
    }
    showAsk(`End this ${noun} now?`,
      button('Save what I did', act(live.end)),
      button('Discard', askToDiscard, 'button danger'),
      button('Keep going', closeAsk, 'button secondary'));
  }
  function askToDiscard() {
    showAsk(`Throw this ${noun} away? It won't be in your history, and you can't undo this.`,
      button('Yes, discard it', () => trySave(store, problem, async () => {
        await live.discard();
        leave('today');
      }), 'button danger'),
      button('No, go back', isRow ? closeAsk : askToEnd, 'button secondary'));
  }

  let timer = null;
  let hasLeft = false;
  function leave(route) {
    hasLeft = true;
    clearInterval(timer);
    goInstead(route);
  }

  // The clock fills the width, whatever lettering the device has.
  let fitted = '';
  function fitClock({ clock: text, movements: { length } }) {
    const width = middle.clientWidth;
    const height = root.clientHeight;
    const key = [text.length, width, height, length].join();
    if (!text || width === 0 || key === fitted) return;
    fitted = key;
    const isWide = width > height;
    clock.style.fontSize = '100px';
    const textWidth = clock.scrollWidth;
    const room = isWide ? width * 0.45 : width;
    const tallest = height * (length > 1 ? 0.2 : 0.34);
    clock.style.fontSize = `${Math.floor(Math.min((room / textWidth) * 98, isWide ? height * 0.5 : tallest))}px`;
  }

  let shownMovements = '';
  function draw() {
    if (hasLeft) return;
    const state = live.tick();
    if (state.isOver) {
      leave(live.route());
      return;
    }
    const view = describe(state);
    root.dataset.phase = view.phase;
    document.documentElement.dataset.phase = view.phase; // behind the notch and home bar
    setText(phaseWord, view.phaseWord);
    setText(where, view.where);
    setText(clock, view.clock);
    clock.hidden = view.clock === '';
    kicker.hidden = !view.isUpNext;
    const key = JSON.stringify(view.movements);
    if (key !== shownMovements) {
      shownMovements = key;
      movements.classList.toggle('many', view.movements.length > 1);
      movements.replaceChildren(...view.movements.map(({ name, dose }) => make('li', {},
        make('span', { class: 'player-name' }, name), dose ? make('span', { class: 'player-dose' }, dose) : null)));
    }
    fitClock(view);
    setText(hint, view.hint);
    setText(next, view.next);
    setText(spoken, [view.phaseWord, view.where, view.isUpNext ? 'Next:' : '', view.movements.map(({ name, dose }) => `${name} ${dose}`).join(', '), view.hint]
      .filter(Boolean).join('. '));

    const main = mainAction(state, plan);
    mainButton.hidden = !main;
    if (main) setText(mainButton, MAIN_WORDS[main]);
    const { paused } = state;
    const isAsking = !ask.hidden;
    controls.hidden = isAsking;
    pauseButton.hidden = paused;
    pauseButton.classList.toggle('player-main', !main); // one filled button at a time
    resumeButton.hidden = !paused;
    endButton.hidden = !paused || isAsking;
    total.hidden = !paused;
    setText(total, `Total time ${formatClock(Math.floor(state.totalMs / 1000))}`);

    const { screenStaysOn, isSaving, hasSound } = live.status();
    screenWarning.hidden = screenStaysOn || paused;
    saveWarning.hidden = isSaving;
    const soundText = !hasSound
      ? 'Sound is off. Tap the screen to turn it on.'
      : 'Beeps are off while the iPhone is in silent mode. You can change this in Settings.';
    soundNote.hidden = paused || (hasSound && (live.soundMode() === 'always' || state.step.phase !== 'countdown'));
    setText(soundNote, soundText);
  }

  const controls = isRow
    ? make('div', { class: 'player-controls single' }, pauseButton, resumeButton)
    : make('div', { class: 'player-controls' },
      control('previous', 'Back', () => live.move('back'), 'Back to the one before'),
      pauseButton,
      resumeButton,
      control('next', 'Skip', () => live.move('skip'), 'Skip this one'));
  const middle = make('div', { class: 'player-middle' }, clock,
    make('div', { class: 'player-words' }, kicker, movements, hint, next, total));
  const root = make('div', { class: 'player', onclick: () => { if (!live.state().paused) live.ensureSound(); } },
    make('h1', { class: 'visually-hidden', tabindex: '-1' }, isRow ? 'Row' : plan.name || 'Workout'),
    spoken,
    make('div', { class: 'player-top' }, phaseWord, where),
    make('div', { class: 'player-notes' }, screenWarning, saveWarning, soundNote, hiddenNote),
    middle,
    make('div', { class: 'player-bottom' }, problem, ask, endButton, mainButton, controls));

  let hiddenAt = null;
  function onVisibility() {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      live.noteSeen();
      return;
    }
    live.wake();
    if (hiddenAt !== null && !live.state().paused) {
      setText(hiddenNote, `The site was hidden for ${formatClock((Date.now() - hiddenAt) / 1000)}. The timer kept going.`);
      hiddenNote.hidden = false;
    }
    hiddenAt = null;
    draw();
  }
  document.addEventListener('visibilitychange', onVisibility);
  if (!hasLeft) timer = setInterval(draw, REDRAW_MS);

  draw();
  document.fonts?.ready.then(() => { fitted = ''; });

  return {
    tabs: false,
    content: root,
    onLeave() {
      hasLeft = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      delete document.documentElement.dataset.phase;
      live.leave();
    },
  };
};
