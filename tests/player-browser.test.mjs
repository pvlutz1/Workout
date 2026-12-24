// Runs the milestone 5 checks in a real browser, with a clock that the tests
// move. Sound, the screen lock and real locking need the iPhone.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { address, browser, errors, heading, options, page, tap } from './browser-page.mjs';

const START = new Date('2027-01-04T15:00:00Z');
const NONE = { kind: 'none' };
const BELL = { kind: 'kettlebell', count: 1, value: 50, unit: 'lb' };
const item = (exerciseName, changes = {}) => ({
  exerciseId: `starter-${exerciseName}`, exerciseName, target: { kind: 'reps', reps: 10 }, load: NONE, side: 'both', slotSec: 20, ...changes,
});
const CIRCUIT = {
  id: 'b1', type: 'circuit', pace: 'slots', sets: 2, breakSec: 15, roundsPerSet: 1,
  items: [item('Two-Hand Swing', { load: BELL }), item('Pull-Up'), item('Goblet Squat')],
};

// Saves a workout straight into the phone's storage, with real exercise ids.
async function saveWorkout(...blocks) {
  await page.evaluate((list) => new Promise((resolve, reject) => {
    const request = indexedDB.open('workout-site-data');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const transaction = request.result.transaction(['exercises', 'workouts'], 'readwrite');
      const reading = transaction.objectStore('exercises').getAll();
      reading.onsuccess = () => {
        const idOf = (name) => reading.result.find((exercise) => exercise.name === name).id;
        for (const block of list) for (const each of block.items) each.exerciseId = idOf(each.exerciseName);
        const time = '2026-12-24T10:00:00.000Z';
        transaction.objectStore('workouts').put({
          id: 'w1', name: 'Test circuit', note: '', blocks: list, createdAt: time, updatedAt: time, deletedAt: null,
        });
      };
      transaction.oncomplete = () => { request.result.close(); resolve(); };
    };
  }), blocks);
  await page.goto(`${address}#workouts`);
  await heading('Workouts');
}

async function start(...blocks) {
  await page.getByText('90 movements to browse').waitFor();
  await saveWorkout(...blocks);
  await page.clock.install({ time: START });
  await page.reload();
  await page.clock.pauseAt(new Date(START.getTime() + 60_000));
  await tap('Start Test circuit');
  await page.locator('.player').waitFor();
}
const run = (seconds) => page.clock.runFor(seconds * 1000);
const read = (name) => page.locator(`.player-${name}`).textContent();
const phase = () => page.locator('.player').getAttribute('data-phase');
const movement = () => page.locator('.player-name').first().textContent();
const save = async () => {
  await tap('Save to history');
  await page.locator('.result-time').waitFor();
  await page.waitForURL(/#history\//);
  await heading('Test circuit');
};
const details = () => page.locator('.session-item .row-detail').allTextContents();

test('a short circuit runs hands-free, ends at 2:15 and is logged', options, async () => {
  await start(CIRCUIT);
  assert.equal(await phase(), 'countdown');
  await run(5.2);
  assert.deepEqual([await phase(), await read('clock'), await movement(), await read('where')], ['work', '0:20', 'Two-Hand Swing', 'Set 1 of 2']);
  assert.equal(await read('next'), 'Next: Pull-Up, 10 reps');
  await run(61);
  assert.equal(await phase(), 'break');
  await run(75);
  await heading('Workout done');
  assert.equal(await page.locator('.result-time').textContent(), '2:15');
  await save();
  assert.deepEqual(await details(), ['2 × 10 reps, 50 lb', '2 × 10 reps', '2 × 10 reps']);
  await page.goto(`${address}#today`);
  await page.getByText('This week: 1 workout, 2 min.').waitFor();
  await page.goto(`${address}#workouts`);
  await page.getByText(/^Last done/).waitFor();
  assert.deepEqual(errors, []);
});

test('pause, skip and back keep the timer and the log right', options, async () => {
  await start(CIRCUIT);
  await run(15);
  await tap('Pause');
  await run(30);
  assert.equal(await phase(), 'paused');
  await tap('Resume');
  await run(12);
  assert.equal(await movement(), 'Pull-Up');
  await tap('Skip this one');
  assert.equal(await movement(), 'Goblet Squat');
  await run(4);
  await tap('Back to the one before');
  assert.equal(await movement(), 'Pull-Up');
  await tap('Skip this one');
  await run(130);
  await heading('Workout done');
  await save();
  assert.deepEqual(await details(), ['2 × 10 reps, 50 lb', '1 not done · 1 × 10 reps', '2 × 10 reps']);
  assert.deepEqual(errors, []);
});

test('every kind of block can be played and logged', options, async () => {
  await start(
    { id: 'b1', type: 'circuit', pace: 'open', sets: 1, breakSec: 0, onSec: 30, items: [item('Push-Up'), item('Pull-Up')] },
    { id: 'b2', type: 'reps', sets: 2, restSec: 10, items: [item('Pull-Up')] },
    { id: 'b3', type: 'timed', workSec: 20, restSec: 10, rounds: 2, items: [item('Two-Hand Swing', { load: BELL })] },
    { id: 'b4', type: 'forTime', rounds: 2, items: [item('Push-Up'), item('Goblet Squat', { load: BELL })] },
  );
  await run(10);
  await tap('Round done');
  await run(26);
  assert.equal(await phase(), 'ready');
  await tap('Start next block');
  await run(8);
  await tap('Set done');
  assert.equal(await phase(), 'rest');
  await run(15);
  await tap('Set done');
  await run(1);
  await tap('Start next block');
  await run(56);
  await tap('Start next block');
  await run(20);
  await tap('Round done');
  await run(20);
  await tap('Finish');
  await heading('Workout done');
  await page.getByLabel('Set 1, extra reps', { exact: true }).fill('7');
  await save();
  const text = await page.locator('#page').textContent();
  for (const expected of ['1 full round', 'Set 1: 1 + 7 reps', '2 × 10 reps', '2 of 2 rounds', 'Finished in 0:35']) {
    assert.ok(text.includes(expected), `${expected} in ${text}`);
  }
  assert.deepEqual(errors, []);
});

test('force-closing during a workout offers Resume from where it was', options, async () => {
  await start(CIRCUIT);
  await run(17);
  const clockBox = await page.locator('.player-clock').boundingBox();
  assert.ok(clockBox.x >= 0 && clockBox.width <= 390, 'the clock fits the screen');
  await page.goto('about:blank');
  await page.goto(address);
  await page.getByText('Unfinished workout').waitFor();
  await run(600);
  await tap('Resume');
  await page.locator('.player').waitFor();
  assert.equal(await movement(), 'Two-Hand Swing');
  // Saved at least every 5 seconds, so at most that much is played again.
  const left = Number((await read('clock')).split(':')[1]);
  assert.ok(left >= 8 && left <= 13, `${left} seconds left`);
  await run(150);
  await heading('Workout done');
  assert.deepEqual(errors, []);
});

test('a phone that sleeps through the workout finds it right on return', options, async () => {
  await start(CIRCUIT);
  await run(6);
  await page.clock.fastForward(40_000);
  await run(0.2);
  assert.equal(await movement(), 'Goblet Squat');
  assert.deepEqual(errors, []);
});

test('ending early asks first, then saves or discards', options, async () => {
  await start(CIRCUIT);
  await run(30);
  await tap('Pause');
  await tap('End workout');
  await tap('Discard');
  await tap('No, go back');
  await tap('Save what I did');
  await heading('Ended early');
  await save();
  await page.getByText('Ended early').waitFor();
  assert.deepEqual(await details(), ['1 × 10 reps, 50 lb · 1 not done', '2 not done', '2 not done']);
  await page.goto(`${address}#workouts`);
  await tap('Start Test circuit');
  await run(6);
  await tap('Pause');
  await tap('End workout');
  await tap('Discard');
  await tap('Yes, discard it');
  await heading('Today');
  assert.equal(await page.getByText('Unfinished workout').count(), 0);
  await page.getByText(/^This week: 1 workout,/).waitFor();
  assert.deepEqual(errors, []);
});

test('corrections, effort and a note are kept, also when the site closes before saving', options, async () => {
  await start(CIRCUIT);
  await run(145);
  await heading('Workout done');
  await page.locator('.item-toggle', { hasText: 'Pull-Up' }).tap();
  await page.getByLabel('Set 2, reps', { exact: true }).fill('6');
  await page.locator('.item-toggle', { hasText: 'Two-Hand Swing' }).tap();
  await page.getByLabel('Set 2, weight').selectOption({ label: '25 lb' });
  await tap('8');
  await page.getByLabel('Note (optional)').fill('Hard but good');
  await run(1);
  await page.goto('about:blank');
  await page.goto(address);
  await tap('Check and save');
  await heading('Workout done');
  await save();
  assert.deepEqual(await details(), ['1 × 10 reps, 50 lb · 1 × 10 reps, 25 lb', '1 × 10 reps · 1 × 6 reps', '2 × 10 reps']);
  await page.getByText('Effort: 8 of 10').waitFor();
  await page.getByText('Hard but good').waitFor();
  assert.deepEqual(errors, []);
});

test('renaming and deleting an exercise leaves the log alone', options, async () => {
  await start(CIRCUIT);
  await run(145);
  await heading('Workout done');
  await save();
  const entry = page.url();
  const before = await page.locator('#page').textContent();
  await page.goto(`${address}#library`);
  await page.getByRole('link', { name: /^Pull-Up/ }).tap();
  await tap('Edit', 'link');
  await page.getByLabel('Name').fill('Chin over bar');
  await tap('Save');
  await heading('Chin over bar');
  await tap('Delete');
  await heading('Library');
  await page.goto(entry);
  await heading('Test circuit');
  assert.equal(await page.locator('#page').textContent(), before);
  assert.deepEqual(errors, []);
});

test('a workout started without saving can be saved at the end', options, async () => {
  await page.goto(`${address}#workouts/new`);
  await page.getByRole('button', { name: /Add movement/ }).tap();
  await page.getByRole('searchbox').fill('Plank');
  await page.locator('.pick').first().tap();
  await tap('Add 1 movement');
  await heading('New workout');
  await tap('Start');
  await tap('Pause');
  await tap('End workout');
  await tap('Save what I did');
  await heading('Ended early');
  await tap('Save to my workouts');
  await page.getByText('Enter a name.').waitFor();
  await page.getByLabel('Name').fill('Planks');
  await tap('Save to my workouts');
  await page.getByText('Saved “Planks” to your workouts.').waitFor();
  await tap('Save to history');
  await heading('Planks');
  await page.goto(`${address}#workouts`);
  await page.getByText(/^Last done/).waitFor();
  assert.deepEqual(await page.locator('.workout .row-name').allTextContents(), ['Planks']);
  await page.getByRole('link', { name: 'New workout' }).waitFor(); // the draft is gone
  assert.deepEqual(errors, []);
});

test('a second workout can not start over an unfinished one', options, async () => {
  await start(CIRCUIT);
  await run(10);
  await page.goto(`${address}#workouts`);
  await tap('Start Test circuit');
  await page.getByText('Finish or discard this workout before you start another.').waitFor();
  await tap('Resume');
  await page.locator('.player').waitFor();
  assert.deepEqual(errors, []);
});

test('beeping in silent mode asks first, and shows for as long as it is on', options, async () => {
  await page.goto(`${address}#settings`);
  await page.getByText('The timer beeps along with your music.').waitFor();
  await tap('Change to beeps in silent mode');
  await tap('Keep my music playing');
  await page.getByText('The timer beeps along with your music.').waitFor();
  await tap('Change to beeps in silent mode');
  await tap('Beep in silent mode');
  await page.getByText('and turns off your music').waitFor();
  await page.reload();
  await page.getByText('and turns off your music').waitFor();
  await tap('Beep along with music');
  await page.getByText('The timer beeps along with your music.').waitFor();
  await tap('Play test beeps');
  await page.getByText('Sound engine: running').waitFor();
  await page.goto(address);
  await start(CIRCUIT);
  await page.getByText('Keep the iPhone out of silent mode to hear the beeps.').waitFor();
  assert.deepEqual(errors, []);
});

test('the sound comes back by itself after another app took it', options, async () => {
  await page.addInitScript(() => {
    const Real = window.AudioContext;
    window.AudioContext = class extends Real {
      constructor() {
        super();
        window.soundOfTest = this;
      }
    };
  });
  await page.goto(address);
  await page.reload();
  await start(CIRCUIT);
  const isOn = async () => {
    for (let tries = 0; tries < 40; tries += 1) {
      if (await page.evaluate(() => window.soundOfTest?.state) === 'running') return true;
      await run(0.5);
    }
    return false;
  };
  assert.equal(await isOn(), true);
  await page.evaluate(() => window.soundOfTest.suspend());
  assert.equal(await isOn(), true);
  assert.deepEqual(errors, []);
});

test('data saved by version 0.6.0 is kept when the site updates', options, async () => {
  const context = await browser.newContext();
  const phone = await context.newPage();
  await phone.goto(`${address}icons/icon-192.png`); // same storage, no site script
  await phone.evaluate(() => new Promise((resolve, reject) => {
    const time = '2026-12-23T12:00:00.000Z';
    const request = indexedDB.open('workout-site-data', 2);
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      for (const name of ['exercises', 'settings', 'workouts']) request.result.createObjectStore(name, { keyPath: 'id' });
    };
    request.onsuccess = () => {
      const transaction = request.result.transaction(['workouts', 'settings'], 'readwrite');
      transaction.objectStore('workouts').put({
        id: 'w1', name: 'Old swings', note: '', createdAt: time, updatedAt: time, deletedAt: null,
        blocks: [{ id: 'b1', type: 'timed', workSec: 30, restSec: 30, rounds: 8, items: [{ exerciseId: 'x', exerciseName: 'Swing', load: { kind: 'none' }, side: 'both' }] }],
      });
      transaction.objectStore('settings').put({
        id: 'settings', createdAt: time, updatedAt: time, firstChangeAt: time, lastChangeAt: time, lastBackupAt: time,
      });
      transaction.oncomplete = () => { request.result.close(); resolve(); };
    };
  }));
  await phone.goto(`${address}#settings`);
  await phone.getByText(/^Last backup: Dec 23, 2026/).waitFor();
  await phone.getByText('The timer beeps along with your music.').waitFor();
  const download = phone.waitForEvent('download');
  await phone.getByRole('button', { name: 'Export backup' }).click();
  await phone.locator('#backup-file').setInputFiles(await (await download).path());
  await phone.getByText(/1 saved workout\. 0 finished workouts\. 0 rows\. 0 runs\.$/).waitFor();
  await phone.goto(`${address}#workouts`);
  await phone.getByRole('button', { name: 'Start Old swings' }).click();
  await phone.locator('.player').waitFor();
  await context.close();
});
