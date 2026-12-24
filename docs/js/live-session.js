// The workout or row that is running now: its events, sounds, screen lock and saving.
// The screens show what this reports.
import { START_SOUND } from './core/data-format.js';
import { createRow, makeRowSteps, newActiveRow, newRowReview, START_ROW_UNIT } from './core/rowing.js';
import { createSession, newReview } from './core/results.js';
import {
  mainAction, makePlan, makeSteps, newActive, nextSounds, pauseWhereSeen, sessionState,
} from './core/session.js';
import { createSound } from './sound.js';
import { createScreenLock } from './wake-lock.js';

const SAVE_EVERY_MS = 4000;
const DOUBLE_TAP_MS = 800;
const AUDIO_TYPES = { always: 'playback', unlessSilent: 'ambient' };

export function createLiveSession({
  store,
  sound = createSound(),
  page = document,
  wakeLock = { request: (type) => navigator.wakeLock.request(type) },
  now = Date.now,
}) {
  let active = null; // as saved, or null when nothing is unfinished
  let steps = [];
  let planned = null;
  let lastMainTap = 0;
  let screenStaysOn = true;
  let isSaving = true;
  let saves = Promise.resolve();
  let settings = { sound: START_SOUND, rowUnit: null };

  const lock = createScreenLock({ page, wakeLock, onChange: (isOn) => { screenStaysOn = isOn; } });
  const time = () => new Date(now()).toISOString();
  const state = () => sessionState(active.plan, steps, active.events, now());

  const isRow = () => active?.kind === 'row';

  function use(record) {
    active = record;
    if (!record) steps = [];
    else steps = isRow() ? makeRowSteps(record.piece) : makeSteps(record.plan);
    planned = null;
  }

  // Saves in order, and keeps the timer going when saving fails.
  function save() {
    const record = active;
    saves = saves.then(() => store.saveActive(record)).then(
      () => { isSaving = true; },
      (error) => {
        console.warn(error);
        isSaving = false;
      },
    );
    return saves;
  }

  function add(type) {
    const at = time();
    active = { ...active, events: [...active.events, { type, at }], seenAt: at, updatedAt: at };
    sound.silence();
    planned = null;
    return save();
  }

  // Both need the tap that this is called from.
  function turnOn() {
    sound.setVolume(settings.sound.volume);
    sound.unlock(AUDIO_TYPES[settings.sound.mode]);
    screenStaysOn = true;
    lock.start();
  }

  // Call from a tap. Returns false when something else is unfinished.
  async function begin(makeRecord) {
    turnOn();
    try {
      if (await live.open()) {
        lock.stop();
        return false;
      }
      const record = await makeRecord(Intl.DateTimeFormat().resolvedOptions().timeZone);
      await store.saveActive(record);
      use(record);
      return true;
    } catch (error) {
      lock.stop();
      throw error;
    }
  }

  const live = {
    useSettings(changes) { settings = { ...settings, ...changes }; },
    soundMode: () => settings.sound.mode,
    rowUnit: () => settings.rowUnit,

    // The unfinished workout or row, if any. One that was running when the site was
    // closed is paused at the last moment it was seen.
    async open() {
      if (!active) {
        const record = await store.readActive();
        if (record && !active) use(pauseWhereSeen(record));
      }
      return active;
    },
    current: () => active,
    isRow,
    // The screen on which the unfinished one goes on.
    route() {
      if (!active) return 'today';
      if (!state().isOver) return 'play';
      return isRow() ? 'row/done' : 'finish';
    },
    steps: () => steps,
    state,

    start: ({ workout, workoutId, isSaved }) => begin(async (timeZone) => {
      const plan = makePlan(workout, await store.readExercises());
      return newActive({ workoutId, isSaved, plan, timeZone }, time());
    }),
    startRow: (piece) => begin((timeZone) => newActiveRow(piece, timeZone, time())),

    // Called often while the player shows.
    tick() {
      const current = state();
      if (!current.paused && !(current.isOver && !current.isComplete)) {
        if (page.visibilityState !== 'hidden') sound.check();
        const next = nextSounds(steps, current, planned);
        planned = next.planned;
        for (const { kind, delaySec } of next.cues) sound.play(kind, delaySec);
      }
      // The end is saved at once, or closing the site now would undo it.
      if (current.isComplete || now() - Date.parse(active.seenAt) >= SAVE_EVERY_MS) live.noteSeen();
      return current;
    },

    noteSeen() {
      if (!active || state().paused) return;
      active = { ...active, seenAt: time() };
      save();
    },

    pause() {
      const current = state();
      if (!current.paused && !current.isOver) add('pause');
    },
    resume() {
      turnOn();
      const current = state();
      if (current.paused && !current.isOver) add('resume');
    },
    move(type) { // 'skip' or 'back'
      const { paused, isOver } = state();
      if (isOver) return;
      add(type);
      if (!paused && !state().isOver) sound.play('change');
    },
    // The large button.
    main() {
      const type = mainAction(state(), active.plan);
      if (!type || now() - lastMainTap < DOUBLE_TAP_MS) return;
      lastMainTap = now();
      add(type);
      if (state().isOver) sound.play('finish');
      else sound.play(type === 'roundDone' ? 'count' : 'change');
    },
    end() {
      if (!state().isOver) add('end');
    },

    // Leaving the player, for any reason.
    leave() {
      if (active && !state().isOver) {
        live.pause();
        sound.silence();
      }
      lock.stop();
    },

    // After the phone was locked or a call took the sound.
    wake: () => sound.wake(),
    ensureSound() {
      if (!sound.isReady()) sound.unlock(AUDIO_TYPES[settings.sound.mode]);
    },
    status: () => ({ screenStaysOn, isSaving, hasSound: sound.isReady() }),

    // The finish screens

    review: () => active.review ?? (isRow() ? newRowReview(settings.rowUnit ?? START_ROW_UNIT) : newReview(active.plan, steps, state().records)),
    saveReview(review) {
      active = { ...active, review };
      return save();
    },
    noteWorkoutSaved(workoutId, workoutName) {
      active = { ...active, workoutId, isSaved: true, plan: { ...active.plan, name: workoutName } };
      return save();
    },
    // The row as it would be saved with this review.
    previewRow: (review) => createRow({ ...active, review }, steps, 'preview', time()),
    async finish() {
      await saves;
      const record = isRow()
        ? await store.finishActive((id, at) => createRow(active, steps, id, at), 'rows')
        : await store.finishActive((id, at) => createSession(active, steps, id, at));
      use(null);
      return record;
    },
    async discard() {
      await saves;
      await store.dropActive();
      sound.silence();
      lock.stop();
      use(null);
    },
  };
  return live;
}
