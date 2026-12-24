// Runs the milestone 6 checks in a real browser, with a clock that the tests
// move. Sound, the screen lock and the rower itself need the owner.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { address, browser, errors, heading, options, page, tap } from './browser-page.mjs';

const START = new Date('2027-01-04T15:00:00Z');
const run = (seconds) => page.clock.runFor(seconds * 1000);
const read = (name) => page.locator(`.player-${name}`).textContent();
const phase = () => page.locator('.player').getAttribute('data-phase');
const fill = (label, text) => page.getByLabel(label, { exact: true }).fill(text);
const text = () => page.locator('#page').textContent();

async function openRow() {
  await page.getByText('90 movements to browse').waitFor();
  await page.clock.install({ time: START });
  await page.goto(`${address}#row`);
  await page.reload(); // the site keeps the clock it started with
  await heading('Row');
  await page.clock.pauseAt(new Date(START.getTime() + 60_000));
}
async function startPiece(piece) {
  await tap(piece);
  await tap('Start');
  await page.locator('.player').waitFor();
}
// Rows a piece that is stopped by hand, and stays on the form after it.
async function rowFor(piece, seconds) {
  await startPiece(piece);
  await run(5 + seconds);
  await tap('Stop');
  await heading('Row done');
}
async function save() {
  await tap('Save row');
  await page.waitForURL(/#row\/(?!done)/);
  await page.locator('.result-time').waitFor();
  await page.getByRole('button', { name: 'Delete row' }).waitFor();
}
const best = (label) => page.locator('.best', { has: page.getByText(label, { exact: true }) });

test('2,000 m in 8:00 shows its split and stroke rate, and is saved', options, async () => {
  await openRow();
  await startPiece('2k');
  assert.deepEqual([await phase(), await read('clock')], ['countdown', '0:05']);
  await run(65);
  assert.deepEqual([await phase(), await read('phase'), await read('clock')], ['work', 'Row', '1:00']);
  assert.equal(await read('next'), 'Tap Stop when the monitor shows 2,000 m');
  await run(420);
  await tap('Stop');
  await heading('Row done');
  await fill('Distance', '2,000');
  assert.equal(await page.locator('.chip[data-key="unit-m"]').getAttribute('aria-pressed'), 'true');
  await fill('Count (strokes)', '240');
  await page.getByText('2:00.0 per 500 m').waitFor();
  await page.getByText('30 strokes per minute').waitFor();
  await page.getByText('Your first 2k best').waitFor();
  await tap('5');
  await save();
  const shown = await text();
  for (const expected of ['8:00.0', '2:00.0', '30', '2,000 m', 'Level 5', 'This is your best 2k.']) {
    assert.ok(shown.includes(expected), `${expected} in ${shown}`);
  }
  await page.goto(`${address}#today`);
  await page.getByText('This week: 1 row, 8 min.').waitFor();
  assert.equal(await page.locator('.week-number').textContent(), '8');
  assert.deepEqual(errors, []);
});

test('a faster 500 m replaces the best, a slower one and 480 m do not', options, async () => {
  await openRow();
  await rowFor('500 m', 120);
  await fill('Distance', '500');
  await save();
  const again = async (seconds, distance, expected) => {
    await page.goto(`${address}#row`);
    await heading('Row');
    await rowFor('500 m', seconds);
    await fill('Distance', distance); // the unit is remembered
    await page.getByText(expected).waitFor();
    await save();
    await page.goto(`${address}#row`);
    await heading('Row');
    return best('500 m').locator('.best-value').textContent();
  };
  assert.equal(await again(130, '500', 'Your best 500 m is 2:00.0.'), '2:00.0');
  assert.equal(await again(110, '480', "Under 500 m, so it can't be a 500 m best."), '2:00.0');
  assert.equal(await again(112, '505', 'New 500 m best. Before: 2:00.0.'), '1:52.0');
  await page.locator('.rows a').first().tap();
  await tap('Delete row');
  await tap('No, keep it');
  await tap('Delete row');
  await tap('Yes, delete it');
  await heading('Row');
  assert.equal(await best('500 m').locator('.best-value').textContent(), '2:00.0');
  assert.deepEqual(errors, []);
});

test('a timed piece stops by itself, and can be saved without a distance', options, async () => {
  await openRow();
  await tap('Other time');
  await page.getByLabel('Time', { exact: true }).selectOption({ label: '1:00' });
  await tap('Start');
  await page.locator('.player').waitFor();
  await run(6);
  assert.equal(await read('clock'), '0:59');
  assert.equal(await page.getByRole('button', { name: 'Stop' }).count(), 0);
  await run(61);
  await heading('Row done');
  await save();
  const shown = await text();
  assert.ok(shown.includes('1:00') && shown.includes('No distance, so there is no split and no best.'), shown);
  assert.ok(!shown.includes('/500 m') && !shown.includes('per 500 m'), shown);
  assert.deepEqual(errors, []);
});

test('miles from the monitor work, and wrong numbers are explained', options, async () => {
  await openRow();
  await rowFor('500 m', 120);
  await tap('Miles');
  await fill('Distance', '0');
  await page.getByText('Enter the distance the monitor shows.').waitFor();
  await tap('Save row');
  await heading('Row done');
  await fill('Distance', '0.31');
  await fill('Count/min', '200');
  await page.getByText('Enter a whole number from 1 to 99.').waitFor();
  await fill('Count/min', '');
  await page.getByText('Your first 500 m best').waitFor();
  await save();
  assert.ok((await text()).includes('500 m'));
  await page.goto(`${address}#settings`);
  await page.getByRole('button', { name: 'Miles', pressed: true }).waitFor();
  await tap('Kilometers');
  await page.getByRole('button', { name: 'Kilometers', pressed: true }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Kilometers', pressed: true }).waitFor();
  assert.deepEqual(errors, []);
});

test('force-closing during a row offers Resume, and the pause rules out a best', options, async () => {
  await openRow();
  await startPiece('500 m');
  await run(65);
  await page.goto('about:blank');
  await page.goto(address);
  await page.getByText('Unfinished row').waitFor();
  await run(300);
  await tap('Resume');
  await page.locator('.player').waitFor();
  const [minutes, seconds] = (await read('clock')).split(':').map(Number);
  assert.ok(minutes * 60 + seconds >= 54 && minutes * 60 + seconds <= 62, `${minutes}:${seconds}`);
  await run(30);
  await tap('Stop');
  await heading('Row done');
  await tap('Meters');
  await fill('Distance', '500');
  await page.getByText("It was paused, so it can't be a best.").waitFor();
  // What was typed survives closing the site before saving.
  await run(1);
  await page.goto('about:blank');
  await page.goto(address);
  await tap('Check and save');
  await heading('Row done');
  assert.equal(await page.getByLabel('Distance', { exact: true }).inputValue(), '500');
  await save();
  assert.deepEqual(errors, []);
});

test('ending early asks first, and a row in its countdown can only be thrown away', options, async () => {
  await openRow();
  await startPiece('30 min');
  await run(2);
  await tap('Pause');
  await tap('End row');
  await page.getByText(/^Throw this row away/).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Save what I did' }).count(), 0);
  await tap('No, go back');
  await tap('Resume');
  await run(63);
  await tap('Pause');
  await tap('End row');
  await tap('Save what I did');
  await heading('Ended early');
  await tap('Meters');
  await fill('Distance', '200');
  await page.getByText("It ended early, so it can't be a 30 min best.").waitFor();
  await tap('Discard row');
  await tap('Yes, discard it');
  await heading('Today');
  assert.equal(await page.getByText('Unfinished row').count(), 0);
  assert.deepEqual(errors, []);
});

test('a workout can not start over an unfinished row', options, async () => {
  await openRow();
  await startPiece('5k');
  await run(20);
  await page.goto(`${address}#row`);
  await heading('Row');
  await tap('Start');
  await page.getByText('Finish or discard this row before you start another.').waitFor();
  await page.goto(`${address}#finish`);
  await page.locator('.player').waitFor();
  assert.deepEqual(errors, []);
});

test('rows are in the backup and come back with it', options, async () => {
  await openRow();
  await rowFor('500 m', 100);
  await tap('Meters');
  await fill('Distance', '500');
  await save();
  await page.goto(`${address}#settings`);
  await heading('Settings');
  const waiting = page.waitForEvent('download');
  await tap('Export backup');
  const file = await (await waiting).path();
  const other = await (await browser.newContext()).newPage();
  await other.goto(`${address}#settings`);
  await other.locator('#backup-file').setInputFiles(file);
  await other.getByText(/ 1 row\. 0 runs\.$/).waitFor();
  await other.getByRole('button', { name: 'Merge' }).click();
  await other.getByText('Done. Added or updated 1.').waitFor();
  await other.goto(`${address}#row`);
  await other.locator('.best-value', { hasText: '1:40.0' }).waitFor();
  await other.context().close();
  assert.deepEqual(errors, []);
});

test('data saved by version 0.7.0 is kept when the site updates', options, async () => {
  const context = await browser.newContext();
  const phone = await context.newPage();
  await phone.goto(`${address}icons/icon-192.png`); // same storage, no site script
  await phone.evaluate(() => new Promise((resolve, reject) => {
    const time = '2026-12-23T12:00:00.000Z';
    const load = { kind: 'none' };
    const block = { id: 'b1', type: 'timed', workSec: 30, restSec: 30, rounds: 8, items: [{ exerciseId: 'x', exerciseName: 'Swing', load, side: 'both', level: null, equipment: [] }] };
    const request = indexedDB.open('workout-site-data', 3);
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      for (const name of ['exercises', 'settings', 'workouts', 'sessions', 'active']) request.result.createObjectStore(name, { keyPath: 'id' });
    };
    request.onsuccess = () => {
      const transaction = request.result.transaction(['sessions', 'settings'], 'readwrite');
      transaction.objectStore('sessions').put({
        id: 's1', workoutId: null, workoutName: 'Old swings', startedAt: time, timeZone: 'UTC', durationSec: 450, status: 'complete',
        plan: { name: 'Old swings', note: '', blocks: [block] }, events: [{ type: 'start', at: time }],
        results: [{ blockId: 'b1', intervals: 8, reps: null, loads: [load] }], effort: null, note: '', createdAt: time, updatedAt: time,
      });
      transaction.objectStore('settings').put({
        id: 'settings', createdAt: time, updatedAt: time, firstChangeAt: time, lastChangeAt: time, lastBackupAt: time,
        sound: { mode: 'always', volume: 'low' },
      });
      transaction.oncomplete = () => { request.result.close(); resolve(); };
    };
  }));
  await phone.goto(`${address}#settings`);
  await phone.getByText(/^Last backup: Dec 23, 2026/).waitFor();
  await phone.getByRole('button', { name: 'Low', pressed: true }).waitFor();
  const download = phone.waitForEvent('download');
  await phone.getByRole('button', { name: 'Export backup' }).click();
  await phone.locator('#backup-file').setInputFiles(await (await download).path());
  await phone.getByText(/1 finished workout\. 0 rows\. 0 runs\.$/).waitFor();
  await phone.goto(`${address}#history/s1`);
  await phone.getByText('8 of 8 rounds').waitFor();
  await context.close();
});
