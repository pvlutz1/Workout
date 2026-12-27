import { BackupError, describeBackup, readBackup } from '../core/backup.js';
import { findExercises } from '../core/library.js';
import { START_ROW_UNIT, UNIT_CHOICES } from '../core/rowing.js';
import { isWidgetCode } from '../core/widget.js';
import { sortWorkouts } from '../core/workout.js';
import { button, make } from '../dom.js';
import { checkForUpdate, isReadyOffline } from '../offline.js';
import { createSound } from '../sound.js';
import { VERSION } from '../version.js';
import { choiceField } from './fields.js';
import { exportBackup } from './export-backup.js';
import { backButton, title, trySave } from './parts.js';

const PROBLEMS = {
  damaged: "This isn't a workout backup, or it is damaged. Nothing was changed.",
  newer: 'This backup was made by a newer version of the site. Close the site, open it again so it updates, then try once more. Nothing was changed.',
  unreadable: "The file couldn't be opened. If it is in iCloud Drive, open it once in the Files app, then try again. Nothing was changed.",
};

const showDate = (iso) => new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

async function readFile(file) {
  // Check the start first, so choosing a long video doesn't fill the memory.
  if (!(await file.slice(0, 1).text()).startsWith('{')) throw new BackupError('damaged');
  return readBackup(await file.text());
}

function contents({ exercises, mine, edited, deleted, workouts, sessions, rows, runs }) {
  return `${exercises} exercises in the library, ${mine} added by you and ${edited} changed by you. ${deleted} deleted. ${workouts} saved workout${workouts === 1 ? '' : 's'}. ${sessions} finished workout${sessions === 1 ? '' : 's'}. ${rows} row${rows === 1 ? '' : 's'}. ${runs} run${runs === 1 ? '' : 's'}.`;
}

function backupSection(store, settings, refresh) {
  const lastBackup = make('p', { class: 'muted' });
  const message = make('p', { role: 'status' });
  const panel = make('div');
  const input = make('input', { id: 'backup-file', class: 'visually-hidden', type: 'file' });

  const showLastBackup = ({ lastBackupAt }) => {
    lastBackup.textContent = lastBackupAt ? `Last backup: ${showDate(lastBackupAt)}` : 'No backup yet.';
  };
  showLastBackup(settings);

  async function runExport() {
    message.textContent = '';
    const result = await exportBackup(store);
    message.textContent = result.message;
    if (result.done) showLastBackup(await store.readSettings());
  }

  const close = () => panel.replaceChildren();
  const cancel = () => {
    close();
    message.textContent = 'Import canceled. Nothing was changed.';
  };
  async function finish(save, describe) {
    let result;
    const place = make('div');
    panel.replaceChildren(place);
    const complete = async () => {
      result = await save();
      close();
      await refresh();
      message.textContent = describe(result);
      showLastBackup(await store.readSettings());
    };
    await trySave(store, place, complete);
  }

  function confirmReplace(backup) {
    panel.replaceChildren(make('div', { class: 'problem', role: 'group', 'aria-label': 'Replace everything' },
      make('p', {}, `This removes everything saved here and puts the backup from ${showDate(backup.exportedAt)} in its place. You can't undo it.`),
      button('Export what is here first', runExport, 'button secondary'),
      button('Replace everything', () => finish(
        () => store.replaceWith(backup),
        () => 'Done. Everything now matches the backup.',
      ), 'button danger'),
      button('Cancel', cancel, 'button secondary')));
  }

  function offerImport(backup) {
    panel.replaceChildren(make('div', { class: 'panel', role: 'group', 'aria-label': 'Import' },
      make('h3', {}, `Backup from ${showDate(backup.exportedAt)}`),
      make('p', {}, contents(describeBackup(backup.stores))),
      button('Merge', () => finish(
        () => store.mergeWith(backup),
        (count) => (count === 0 ? 'Nothing to add. Everything in the backup is already here.' : `Done. Added or updated ${count}.`),
      )),
      make('p', { class: 'muted' }, 'Adds what is missing. Where both have the same exercise or workout, the newer one stays.'),
      button('Replace everything', () => confirmReplace(backup), 'button secondary'),
      make('p', { class: 'muted' }, 'Removes what is here first. Asks you once more.'),
      button('Cancel', cancel, 'button secondary')));
  }

  let latest = null;
  input.addEventListener('change', async () => {
    const [file] = input.files;
    if (!file) return;
    latest = file;
    close();
    message.textContent = `Reading ${file.name}…`;
    try {
      const backup = await readFile(file);
      if (latest !== file) return;
      message.textContent = '';
      offerImport(backup);
    } catch (error) {
      if (latest !== file) return;
      message.textContent = PROBLEMS[error instanceof BackupError ? error.code : 'unreadable'];
    } finally {
      if (latest === file) input.value = ''; // lets the same file be chosen again
    }
  });

  return make('section', { 'aria-labelledby': 'backup-heading' },
    make('h2', { id: 'backup-heading' }, 'Backup'),
    make('p', {}, 'Everything is saved only on this device. A backup file keeps it safe if the icon or the phone is lost.'),
    make('p', { class: 'muted' }, 'The file includes the routes of your runs, so it can show where you live. Keep it private.'),
    lastBackup,
    button('Export backup', runExport),
    make('label', { class: 'button secondary', for: 'backup-file' }, 'Import backup'),
    input,
    message,
    panel);
}

// Beeping in silent mode stops music on the iPhone, so that choice asks first,
// says so, and stays marked for as long as it is on.
function soundSection(store, live, settings) {
  let { sound } = settings;
  const tester = createSound();
  const area = make('div');
  const report = make('p', { class: 'muted', role: 'status' });
  const problem = make('div');
  const AUDIO_TYPES = { always: 'playback', unlessSilent: 'ambient' };

  const save = (changes) => trySave(store, problem, async () => {
    await store.changeSound(changes);
    sound = { ...sound, ...changes };
    live.useSettings({ sound });
    show();
  });

  async function play() {
    tester.setVolume(sound.volume);
    await tester.unlock(AUDIO_TYPES[sound.mode]);
    tester.silence();
    [0, 1, 2].forEach((second) => tester.play('count', second));
    tester.play('change', 3);
    report.textContent = tester.report();
  }

  function askForAlways() {
    area.replaceChildren(make('div', { class: 'problem', role: 'group', 'aria-label': 'Beep in silent mode' },
      make('p', {}, 'The iPhone turns off Spotify and other music when the timer beeps in silent mode. Is that what you want?'),
      button('Keep my music playing', show),
      button('Beep in silent mode', () => save({ mode: 'always' }), 'button secondary')));
  }

  function show() {
    const isAlways = sound.mode === 'always';
    report.textContent = '';
    area.replaceChildren(
      make('p', { class: isAlways ? 'note' : '' }, isAlways
        ? 'The timer beeps even in silent mode, and turns off your music.'
        : 'The timer beeps along with your music. Keep the iPhone out of silent mode to hear it.'),
      isAlways
        ? button('Beep along with music', () => save({ mode: 'unlessSilent' }))
        : button('Change to beeps in silent mode', askForAlways, 'link quiet'),
      choiceField({
        label: 'Beep volume', key: 'volume', value: sound.volume,
        options: [{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }],
        onchange: (volume) => save({ volume }),
      }),
      button('Play test beeps', play, 'button secondary'),
      report);
  }
  show();
  return {
    stop: () => tester.silence(),
    section: make('section', { 'aria-labelledby': 'sound-heading' }, make('h2', { id: 'sound-heading' }, 'Sound'), area, problem),
  };
}

function rowingSection(store, live, { rowUnit }) {
  const area = make('div');
  const problem = make('div');
  function show(unit) {
    area.replaceChildren(choiceField({
      label: "The unit of distance on your rower's monitor", key: 'unit', value: unit, options: UNIT_CHOICES,
      onchange: (chosen) => trySave(store, problem, async () => {
        await store.changeRowUnit(chosen);
        live.useSettings({ rowUnit: chosen });
        show(chosen);
        area.querySelector(`[data-key="unit-${chosen}"]`).focus();
      }),
    }));
  }
  show(rowUnit ?? START_ROW_UNIT);
  return make('section', { 'aria-labelledby': 'rowing-heading' },
    make('h2', { id: 'rowing-heading' }, 'Rowing'), area, problem,
    make('p', { class: 'muted' }, 'Rows you already saved keep their distance.'));
}

const SENT_WORDS = {
  sent: 'Sent. The widget picks it up the next time it refreshes.',
  empty: 'Connected. Nothing is sent yet, because nothing is saved here. If your workouts are missing, open the site from its Home Screen icon.',
  failed: "It couldn't be sent. Check your connection. The site tries again the next time you open it.",
};

// The only part of the site that sends anything, so it says what and where.
function widgetSection(store, widget, settings) {
  const area = make('div');
  const problem = make('div');
  const message = make('p', { role: 'status' });
  const what = make('p', { class: 'muted' }, 'It sends the kind and the day of each workout, row and run, and how many you did each week, to your own Firebase project at Google. Disconnect deletes it there. Names, reps, times, distances, notes and routes stay on this phone.');

  async function send() {
    message.textContent = 'Sending…';
    message.textContent = SENT_WORDS[await widget.sendNow()] ?? '';
  }
  const save = (code) => trySave(store, problem, async () => {
    await store.changeWidgetCode(code);
    message.textContent = '';
    show(code);
  });

  function showConnected(code) {
    const sentAt = widget.lastSentAt(code);
    const last = make('p', { class: 'muted' }, sentAt ? `Last sent: ${showDate(sentAt)}` : 'Nothing has been sent yet.');
    area.replaceChildren(
      make('p', {}, 'Your widget is connected. It gets every workout, row and run you save.'),
      last,
      button('Send now', async () => {
        await send();
        const time = widget.lastSentAt(code);
        if (time) last.textContent = `Last sent: ${showDate(time)}`;
      }, 'button secondary'),
      button('Disconnect', async () => {
        if (!await save(null)) return;
        message.textContent = await widget.remove(code) ? 'Disconnected, and deleted at Google.'
          : "Disconnected. What was sent couldn't be deleted at Google, because there was no connection.";
      }, 'link quiet'));
  }

  function showForm() {
    const input = make('input', {
      id: 'widget-code', type: 'text', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false',
      'aria-describedby': 'widget-code-problem',
    });
    const wrong = make('p', { id: 'widget-code-problem', class: 'field-problem', role: 'alert' });
    area.replaceChildren(
      make('p', {}, 'Your widget can show each workout, row and run you save here.'),
      make('label', { class: 'field', for: 'widget-code' }, 'Widget code'), input, wrong,
      button('Connect', async () => {
        const code = input.value.trim();
        const isGood = isWidgetCode(code);
        wrong.textContent = isGood ? '' : "This isn't a widget code. Copy the whole code and paste it here.";
        input.setAttribute('aria-invalid', String(!isGood));
        if (!isGood || !await save(code)) return;
        await send();
        show(code);
      }));
  }

  const show = (code) => (code ? showConnected(code) : showForm());
  show(settings.widgetCode);
  return make('section', { 'aria-labelledby': 'widget-heading' },
    make('h2', { id: 'widget-heading' }, 'Widget'), area, problem, message, what);
}

const UPDATE_WORDS = {
  current: 'You have the newest version.',
  ready: 'An update is ready. Tap Update now at the top of the screen.',
  failed: "The update couldn't be downloaded. Check your connection and try again in a few minutes.",
  unavailable: "This browser can't keep the site for offline use.",
};

async function versionSection() {
  const message = make('p', { role: 'status' });
  const check = button('Check for an update', async () => {
    check.disabled = true;
    message.textContent = 'Checking…';
    message.textContent = UPDATE_WORDS[await checkForUpdate()];
    check.disabled = false;
  }, 'button secondary');
  return make('section', {},
    make('h2', {}, 'This version'),
    make('p', {}, `Version ${VERSION}`),
    make('p', { class: 'muted' }, await isReadyOffline()
      ? 'It is stored on this device and works without a connection.'
      : "It isn't stored on this device yet. Keep the site open for a moment while you are online."),
    check,
    message);
}

async function storageNote() {
  const isKept = await navigator.storage?.persisted?.().catch(() => false);
  return isKept
    ? 'This browser has agreed not to clear your data by itself.'
    : 'This browser may clear your data if the site is unused for a long time or space runs out. Keep a recent backup.';
}

export const settingsScreen = (store, live, widget) => async () => {
  const deletedExercises = make('div');
  const deletedWorkouts = make('div');

  async function showDeleted() {
    showList(deletedExercises, findExercises(await store.readExercises(), { deleted: true }), store.restoreExercise);
    showList(deletedWorkouts, sortWorkouts(await store.readWorkouts(), { deleted: true }), store.restoreWorkout);
  }

  function showList(place, deleted, restore) {
    if (deleted.length === 0) {
      place.replaceChildren(make('p', { class: 'muted' }, 'Nothing is deleted.'));
      return;
    }
    const problem = make('div');
    place.replaceChildren(problem, make('ul', { class: 'rows' }, deleted.map(({ id, name }) => make('li', { class: 'row-with-button' },
      make('span', { class: 'row-name' }, name),
      make('button', {
        type: 'button', class: 'small-button', 'aria-label': `Restore ${name}`,
        onclick: () => trySave(store, problem, async () => {
          await restore(id);
          await showDeleted();
        }),
      }, 'Restore')))));
  }
  await showDeleted();
  const settings = await store.readSettings();
  const sound = soundSection(store, live, settings);

  return {
    onLeave: sound.stop,
    content: make('div', {},
      backButton('Today', 'today'),
      title('Settings'),
      sound.section,
      rowingSection(store, live, settings),
      widgetSection(store, widget, settings),
      backupSection(store, settings, showDeleted),
      make('section', {}, make('h2', {}, 'Saved data'), make('p', {}, await storageNote())),
      make('section', {}, make('h2', {}, 'Deleted exercises'), deletedExercises),
      make('section', {}, make('h2', {}, 'Deleted workouts'), deletedWorkouts),
      make('section', {},
        make('h2', {}, 'Tests'),
        make('p', {}, 'Check the screen, the beeps and reading a run file. These save nothing.'),
        make('a', { class: 'button secondary', href: '#settings/tests' }, 'Open the tests')),
      await versionSection()),
  };
};
