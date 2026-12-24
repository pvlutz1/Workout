// Runs the milestone 7 checks in a real browser with made-up runs. The iPhone's
// file picker and the shape of a real route need the owner.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { address, browser, errors, heading, options, page, tap } from './browser-page.mjs';
import { fastMileRun, gpx, point, steady } from './helpers.mjs';

const file = (name, text) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(text) });
const fill = (label, text) => page.getByLabel(label, { exact: true }).fill(text);
const text = () => page.locator('#page').textContent();
const lines = () => page.locator('.import-line').allTextContents();
const best = (label) => page.locator('.best', { has: page.getByText(label, { exact: true }) }).locator('.best-value').textContent();
// Later than the other made-up runs, and with a jump in the middle.
const later = (points) => points.map((each) => ({ ...each, time: new Date(Date.parse(each.time) + 86_400_000).toISOString() }));

async function open(route, name) {
  await page.goto(`${address}#${route}`);
  await heading(name);
}
async function importFiles(files, summary) {
  await page.locator('#run-files').setInputFiles(files);
  await page.getByText(summary, { exact: true }).waitFor();
}
async function addByHand({ date, distance, minutes, seconds = '' }) {
  await open('runs/new', 'Add a run');
  await fill('Date', date);
  if (/^\d/.test(distance) && !['1 mile', '5K', '10K'].includes(distance)) await fill('Miles', distance);
  else await tap(distance);
  await fill('Minutes', minutes);
  await fill('Seconds', seconds);
  await tap('Save run');
  await page.getByRole('button', { name: 'Delete run' }).waitFor();
}

test('three files at once: one new, one already here and one damaged', options, async () => {
  const known = file('known.gpx', gpx(steady(0, 600)));
  await heading('Today');
  await importFiles([known], '1 imported');
  await heading('Import runs');
  await open('runs', 'Runs');
  const fresh = gpx(later([...steady(0, 600), point(601, 9000), ...steady(605, 1200, 1815)]));
  await importFiles([file('new.gpx', fresh), known, file('broken.gpx', fresh.slice(0, 3000))], '1 imported, 1 already here, 1 not usable');
  const [first, second, third] = await lines();
  assert.match(first, /^Imported: 2\.24 mi on .*new\.gpxIgnored 1 bad GPS point$/);
  assert.match(second, /^Already imported: 1\.12 mi on .*known\.gpx$/);
  assert.equal(third, "broken.gpx is damaged and can't be read. Export it again.");
  await page.getByText('Imported: 2.24 mi', { exact: false }).first().tap();
  await page.locator('svg.route').waitFor();
  await page.getByRole('button', { name: 'Back' }).tap();
  await heading('Import runs');
  assert.equal((await lines()).length, 3); // the results are still there
  await open('runs', 'Runs');
  assert.equal(await page.locator('a[href^="#runs/"] >> text=/mi ·/').count(), 2);
  assert.deepEqual(errors, []);
});

test('the fast mile in the middle of a run is found and becomes the record', options, async () => {
  await heading('Today');
  await importFiles([file('fast.gpx', fastMileRun())], '1 imported');
  await open('runs', 'Runs');
  assert.equal(await best('1 mile'), '7:00');
  assert.equal(await best('5K'), '–');
  await page.getByText('Run 5K (3.11 mi) to set this.').waitFor();
  assert.deepEqual(errors, []);
});

test('a hand-entered 5K in 25:00 is 8:03 per mile and the record until a faster one', options, async () => {
  await addByHand({ date: '2026-01-05', distance: '5K', minutes: '25' });
  const shown = await text();
  assert.ok(shown.includes('8:03 /mi') && shown.includes('Your best 5K') && shown.includes('added by hand'), shown);
  await addByHand({ date: '2026-01-06', distance: '3.11', minutes: '26', seconds: '10' });
  await open('runs', 'Runs');
  assert.equal(await best('5K'), '25:00');
  await addByHand({ date: '2026-01-07', distance: '5K', minutes: '24', seconds: '59' });
  await open('runs', 'Runs');
  assert.equal(await best('5K'), '24:59');
  await page.locator('a.best').tap();
  await tap('Delete run');
  await tap('Yes, delete it');
  await heading('Runs');
  assert.equal(await best('5K'), '25:00');
  assert.deepEqual(errors, []);
});

test('weekly miles are the sum of the runs from Monday to Sunday', options, async () => {
  // January 5, 2026 is a Monday.
  for (const [date, distance] of [['2026-01-04', '1.5'], ['2026-01-05', '2.25'], ['2026-01-11', '4']]) {
    await addByHand({ date, distance, minutes: '50' });
  }
  await open('runs', 'Runs');
  const weeks = await page.locator('.week-head').allTextContents();
  assert.deepEqual(weeks.slice(-2), ['Week of Jan 5, 20266.25 mi', 'Week of Dec 29, 20251.50 mi'].map((week) =>
    (new Date().getFullYear() === 2026 ? week.replace('Jan 5, 2026', 'Jan 5') : week)));
  assert.deepEqual(errors, []);
});

test('this week on Today counts a run added today', options, async () => {
  await open('runs/new', 'Add a run');
  await fill('Miles', '2');
  await fill('Minutes', '20');
  await page.getByText('10:00 /mi').waitFor();
  await tap('Save run');
  await page.getByRole('button', { name: 'Delete run' }).waitFor();
  await open('today', 'Today');
  await page.getByText('This week: 1 run, 2.00 mi.').waitFor();
  assert.deepEqual(errors, []);
});

test('wrong entries are explained and not saved', options, async () => {
  await open('runs/new', 'Add a run');
  await tap('Save run');
  await page.getByText('Enter the distance.').waitFor();
  await fill('Miles', '0');
  await page.getByText('Enter miles from 0.01 to 200.').waitFor();
  await tap('5K');
  await tap('Save run');
  await page.getByText('Time must be more than zero.').waitFor();
  await fill('Seconds', '75');
  await page.getByText('Use 0 to 59.').waitFor();
  await fill('Seconds', '');
  await fill('Minutes', '2');
  await tap('Save run');
  await page.getByText('Nobody runs that fast. Check the distance and the time.').waitFor();
  await fill('Minutes', '25');
  await fill('Date', '2126-01-01');
  await tap('Save run');
  await page.getByText("The date can't be in the future.").waitFor();
  await open('runs', 'Runs');
  await page.getByText('Import or add a run and it will show up here.').waitFor();
  assert.deepEqual(errors, []);
});

test('correcting a run changes its record and can be taken back', options, async () => {
  await heading('Today');
  await importFiles([file('fast.gpx', fastMileRun())], '1 imported');
  await page.locator('.import-line a').tap();
  await tap('Correct distance or time', 'link');
  await heading('Correct run');
  assert.equal(await page.getByLabel('Miles', { exact: true }).inputValue(), '2.62');
  await fill('Minutes', '26');
  await fill('Seconds', '46');
  await tap('Save');
  await page.getByText('Corrected by you').waitFor();
  assert.ok((await text()).includes('2.62 mi in 24:20'));
  assert.equal(await best('1 mile'), '7:42');
  await tap('Correct distance or time', 'link');
  await tap('Go back to those numbers');
  await page.getByText('24:20', { exact: true }).waitFor();
  assert.equal(await page.getByText('Corrected by you').count(), 0);
  assert.equal(await best('1 mile'), '7:00');
  assert.deepEqual(errors, []);
});

test('importing a run that was typed in asks which to keep', options, async () => {
  await addByHand({ date: '2026-01-02', distance: '1.1', minutes: '10' });
  await open('runs', 'Runs');
  await importFiles([file('same.gpx', gpx(steady(0, 600)))], '1 imported');
  await page.getByText(/^You also typed in a run of 1\.10 mi in 10:00 that day/).waitFor();
  await tap('Yes, keep the imported one');
  await page.getByText('The one you typed in is removed.').waitFor();
  await open('runs', 'Runs');
  assert.equal(await page.getByText(/ mi · /).count(), 1);
  assert.equal(await page.getByText('by hand', { exact: false }).count(), 1); // only the button
  assert.deepEqual(errors, []);
});

test('a run that can not be saved is kept for another try', options, async () => {
  await heading('Today');
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function fail() {
      IDBObjectStore.prototype.put = put;
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });
  await page.locator('#run-files').setInputFiles([file('a.gpx', gpx(steady(0, 600))), file('b.gpx', gpx(later(steady(0, 700))))]);
  await page.getByText("This wasn't saved.").waitFor();
  await tap('Try again');
  await page.getByText('2 imported', { exact: true }).waitFor();
  assert.equal((await lines()).length, 2);
});

test('a file name is shown as text, and a photo is refused', options, async () => {
  await heading('Today');
  await importFiles([file('<img src=x>.png', '\u0089PNG')], '0 imported, 1 not usable');
  assert.equal((await lines())[0], "<img src=x>.png isn't a GPX file. Export the run as GPX and try again.");
  assert.deepEqual(errors, []);
});

test('runs and their routes are in the backup and come back with it', options, async () => {
  await heading('Today');
  await importFiles([file('fast.gpx', fastMileRun())], '1 imported');
  await page.locator('.import-line a').tap();
  const drawn = await page.locator('.route-line').getAttribute('points');
  await open('settings', 'Settings');
  const waiting = page.waitForEvent('download');
  await tap('Export backup');
  const backup = await (await waiting).path();
  const other = await (await browser.newContext()).newPage();
  await other.goto(`${address}#settings`);
  await other.locator('#backup-file').setInputFiles(backup);
  await other.getByText(/ 1 run\.$/).waitFor();
  await other.getByRole('button', { name: 'Merge' }).click();
  await other.getByText('Done. Added or updated 1.').waitFor();
  await other.goto(`${address}#runs`);
  await other.locator('a.best').click();
  assert.equal(await other.locator('.route-line').getAttribute('points'), drawn);
  await other.context().close();
  assert.deepEqual(errors, []);
});

test('data saved by version 0.8.0 is kept when the site updates', options, async () => {
  const context = await browser.newContext();
  const phone = await context.newPage();
  await phone.goto(`${address}icons/icon-192.png`); // same storage, no site script
  await phone.evaluate(() => new Promise((resolve, reject) => {
    const time = '2026-12-23T12:00:00.000Z';
    const request = indexedDB.open('workout-site-data', 4);
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      for (const name of ['exercises', 'settings', 'workouts', 'sessions', 'active', 'rows']) request.result.createObjectStore(name, { keyPath: 'id' });
    };
    request.onsuccess = () => {
      const transaction = request.result.transaction(['rows', 'settings'], 'readwrite');
      transaction.objectStore('rows').put({
        id: 'r1', startedAt: time, timeZone: 'UTC', pieceType: '500m', targetMeters: 500, targetSec: null, durationSec: 111, pausedSec: 0,
        distanceMeters: 500, strokes: null, strokeRate: null, resistance: null, note: '', createdAt: time, updatedAt: time,
      });
      transaction.objectStore('settings').put({
        id: 'settings', createdAt: time, updatedAt: time, firstChangeAt: time, lastChangeAt: time, lastBackupAt: time,
        sound: { mode: 'always', volume: 'low' }, rowUnit: 'km',
      });
      transaction.oncomplete = () => { request.result.close(); resolve(); };
    };
  }));
  await phone.goto(`${address}#settings`);
  await phone.getByText(/^Last backup: Dec 23, 2026/).waitFor();
  await phone.getByRole('button', { name: 'Low', pressed: true }).waitFor();
  await phone.getByText('The timer beeps along with your music.').waitFor(); // was 'always'
  await phone.getByRole('button', { name: 'Kilometers', pressed: true }).waitFor();
  const download = phone.waitForEvent('download');
  await phone.getByRole('button', { name: 'Export backup' }).click();
  await phone.locator('#backup-file').setInputFiles(await (await download).path());
  await phone.getByText(/1 row\. 0 runs\.$/).waitFor();
  await phone.goto(`${address}#row`);
  await phone.locator('.best-value', { hasText: '1:51.0' }).waitFor();
  await context.close();
});
