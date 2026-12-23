import { formatClock } from '../core/format.js';
import { nextCues, timerState } from '../core/timer.js';
import { createSound } from '../sound.js';
import { createScreenLock } from '../wake-lock.js';

const PLAN = { totalSec: 180, phaseSec: 30 };
const REDRAW_MS = 100;
const CUE_FLASH_MS = 400;
const element = (id) => document.getElementById(id);

export function setUpTimerTest() {
  const clock = element('timer-clock');
  const status = element('timer-status');
  const hiddenNote = element('timer-hidden');
  const button = element('timer-button');
  const warning = element('screen-warning');
  const refuseLock = element('refuse-lock');
  const soundStatus = element('sound-status');
  const sound = createSound({ onChange: () => showSoundStatus() });

  let startedAt = null; // null when no timer is running
  let plannedUpTo = 0;
  let hiddenAt = null;
  let redraw = null;
  let screenStaysOn = false;

  const screenLock = createScreenLock({
    page: document,
    wakeLock: {
      request: (type) =>
        refuseLock.checked
          ? Promise.reject(new Error('Refused by the test switch'))
          : navigator.wakeLock.request(type),
    },
    onChange(isOn) {
      screenStaysOn = isOn;
      warning.hidden = isOn;
      draw();
    },
  });

  const soundMode = () => document.querySelector('input[name="sound"]:checked').value;
  const showSoundStatus = () => {
    const advice = sound.isReady() ? '' : "Sound isn't working. Tap Play test beeps to try again. ";
    soundStatus.textContent = advice + sound.report();
  };

  function flash() {
    clock.classList.add('cue');
    setTimeout(() => clock.classList.remove('cue'), CUE_FLASH_MS);
  }

  function draw() {
    if (startedAt === null) return;
    const { elapsedSec, done } = timerState(PLAN, startedAt, Date.now());
    const next = nextCues(PLAN, plannedUpTo, elapsedSec);
    plannedUpTo = next.plannedUpTo;
    for (const { kind, delaySec } of next.cues) {
      sound.play(kind, delaySec);
      setTimeout(flash, delaySec * 1000);
    }
    // Whole seconds that have passed, as a stopwatch shows them.
    clock.textContent = formatClock(Math.floor(elapsedSec));
    if (done) {
      stop('Finished: 3 minutes');
      return;
    }
    const part = Math.floor(elapsedSec / PLAN.phaseSec) + 1;
    const text = `Part ${part} of ${PLAN.totalSec / PLAN.phaseSec}${screenStaysOn ? '. Keeping the screen on' : ''}`;
    if (status.textContent !== text) status.textContent = text;
  }

  function start() {
    startedAt = Date.now();
    sound.silence();
    plannedUpTo = 0;
    hiddenAt = null;
    screenStaysOn = false;
    hiddenNote.textContent = '';
    button.textContent = 'Stop timer';
    element('refuse-field').disabled = true;
    sound.unlock(soundMode()).then(showSoundStatus);
    screenLock.start();
    redraw = setInterval(draw, REDRAW_MS);
    draw();
  }

  function stop(message) {
    startedAt = null;
    clearInterval(redraw);
    screenLock.stop();
    warning.hidden = true;
    status.textContent = message;
    button.textContent = 'Start timer';
    element('refuse-field').disabled = false;
  }

  function stopEarly() {
    if (startedAt === null) return;
    sound.silence();
    stop('Stopped');
  }

  button.addEventListener('click', () => {
    if (startedAt === null) start();
    else stopEarly();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      return;
    }
    sound.wake().then(() => {
      if (startedAt !== null) showSoundStatus();
    });
    if (startedAt === null || hiddenAt === null) return;
    const hiddenSec = (Date.now() - hiddenAt) / 1000;
    hiddenNote.textContent = `The site was hidden for ${formatClock(hiddenSec)}. The timer kept going.`;
    draw();
  });

  for (const choice of document.querySelectorAll('input[name="sound"]')) {
    choice.addEventListener('change', () => sound.unlock(soundMode()).then(showSoundStatus));
  }

  element('beep-button').addEventListener('click', async () => {
    await sound.unlock(soundMode());
    sound.silence(); // a second tap starts again instead of overlapping
    showSoundStatus();
    [0, 1, 2].forEach((second) => sound.play('count', second));
    sound.play('change', 3);
  });

  return { stopEarly };
}
