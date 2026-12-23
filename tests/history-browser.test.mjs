// Runs the history and chart checks of milestone 8 in a real browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { address, errors, heading, options, page, tap } from './browser-page.mjs';
import { bell, finishedRow, finishedRun, finishedWorkout, planItem, slotsWorkout } from './helpers.mjs';

const NOW = new Date('2027-01-13T15:00:00Z'); // a Wednesday
const at = (day) => `${day}T10:00:00.000Z`;
const text = () => page.locator('#page').textContent();
const names = () => page.locator('.rows .row-name').allTextContents();
const best = (label) => page.locator('.best', { has: page.getByText(label, { exact: true }) }).locator('.best-value').textContent();

const SESSIONS = [
  slotsWorkout({ id: 's1', startedAt: at('2026-12-29'), reps: [[10, 5], [10, 5]], durationSec: 610 }),
  slotsWorkout({ id: 's2', startedAt: at('2027-01-05'), reps: [[12, 6], [12, 6]], durationSec: 1200 }),
  slotsWorkout({ id: 's3', startedAt: at('2027-01-12'), reps: [[11, 5], [11, 5]], durationSec: 900, load: bell(25) }),
];
const ROWS = [
  finishedRow('r1', at('2027-01-04'), 120), finishedRow('r2', at('2027-01-06'), 112), finishedRow('r3', at('2027-01-11'), 115),
];
const RUNS = [finishedRun('n1', at('2027-01-10'), 3, 1500), finishedRun('n2', at('2027-01-13'), 2, 1200)];

async function open(route, name) {
  await page.goto(`${address}#${route}`);
  await heading(name);
}
async function begin(data = { sessions: SESSIONS, rows: ROWS, runs: RUNS }) {
  await heading('Today');
  if (Object.keys(data).length > 0) await page.evaluate((stores) => new Promise((resolve, reject) => {
    const request = indexedDB.open('workout-site-data');
    request.onsuccess = () => {
      const transaction = request.result.transaction(Object.keys(stores), 'readwrite');
      for (const [store, records] of Object.entries(stores)) records.forEach((record) => transaction.objectStore(store).put(record));
      transaction.oncomplete = () => { request.result.close(); resolve(); };
      transaction.onerror = () => reject(transaction.error);
    };
  }), data);
  await page.clock.setFixedTime(NOW);
  await tap('History', 'link');
  await heading('History');
}

// The numbers of a chart, from the table below it.
const card = (name) => page.locator('.chart-card', { has: page.getByRole('heading', { name, exact: true }) });
async function numbers(where) {
  await where.locator('summary').tap();
  return (await where.locator('tbody tr').allTextContents());
}

test('one list has everything, newest first, and the filter stays after Back', options, async () => {
  await begin();
  assert.deepEqual(await names(), [
    '2.00 mi', 'Test circuit', '500 m', '3.00 mi', '500 m', 'Test circuit', '500 m', 'Test circuit',
  ]);
  await tap('Rows');
  assert.deepEqual(await names(), ['500 m', '500 m', '500 m']);
  await page.locator('.rows a').first().tap();
  await heading('Row, 500 m');
  await tap('Back');
  await heading('History');
  assert.equal(await page.locator('.chip[aria-pressed="true"]').textContent(), 'Rows');
  assert.deepEqual(errors, []);
});

test('an empty history says how to fill it', options, async () => {
  await begin({});
  for (const view of [null, 'Charts']) {
    if (view) await tap(view, 'link');
    await page.getByText('Finish a workout, row or run and it will show up here.').waitFor();
  }
  await tap('Records', 'link');
  await page.getByText('Row 2,000 m to set this.').waitFor();
  assert.deepEqual(errors, []);
});

test('correcting and deleting a workout changes the records', options, async () => {
  await begin();
  await tap('Records', 'link');
  assert.equal(await best('Test circuit'), '36 reps');
  await page.locator('a.best', { hasText: 'Test circuit' }).tap();
  await page.getByText('Your best result up to that day.').waitFor();
  await tap('Correct this workout', 'link');
  await heading('Correct workout');
  await page.locator('.item-toggle').first().tap();
  await page.getByLabel('Set 1', { exact: true }).fill('0');
  await page.getByLabel('Note (optional)').fill('Stopped to answer the door');
  await tap('Save');
  await page.getByText('Stopped to answer the door').waitFor();
  assert.ok((await text()).includes('1 not done · 1 × 12 reps, 50 lb'));
  await open('history/records', 'History');
  assert.equal(await best('Test circuit'), '32 reps'); // the one of January 12
  await page.locator('a.best', { hasText: 'Test circuit' }).tap();
  await tap('Delete workout');
  await tap('No, keep it');
  await tap('Delete workout');
  await tap('Yes, delete it');
  await heading('History');
  assert.equal(await best('Test circuit'), '30 reps');
  await tap('List', 'link');
  await page.getByText('Show', { exact: true }).waitFor();
  assert.equal((await names()).filter((name) => name === 'Test circuit').length, 2);
  assert.deepEqual(errors, []);
});

test('a finish time can be corrected, but not to zero', options, async () => {
  const session = finishedWorkout({
    id: 't1', startedAt: at('2027-01-12'), durationSec: 330,
    blocks: [{ id: 'b1', type: 'forTime', rounds: 1, items: [planItem('Swing')] }],
    results: [{ blockId: 'b1', finished: true, totalSec: 330, roundSecs: [330], loads: [bell(50)] }],
  });
  await begin({ sessions: [session] });
  await page.locator('.rows a').tap();
  await tap('Correct this workout', 'link');
  await heading('Correct workout');
  await page.getByLabel('Minutes').fill('0');
  await page.getByLabel('Seconds').fill('0');
  await tap('Save');
  await page.getByText('Time must be more than zero.').waitFor();
  await page.getByLabel('Minutes').fill('4');
  await tap('Save');
  await heading('Test circuit');
  await page.getByText('Finished in 4:00').waitFor();
  assert.equal(await page.locator('.result-time').textContent(), '4:00');
  assert.deepEqual(errors, []);
});

test('correcting a row changes the best', options, async () => {
  await begin();
  await open('row/r2', 'Row, 500 m');
  await tap('Correct this row', 'link');
  await heading('Correct row');
  await page.getByLabel('Distance', { exact: true }).fill('480');
  await page.getByText("Under 500 m, so it can't be a 500 m best.").waitFor();
  await tap('Save');
  await page.getByText('480 m', { exact: true }).waitFor();
  await open('history/records', 'History');
  assert.equal(await best('500 m'), '1:55.0');
  await open('row/r1', 'Row, 500 m');
  await tap('Correct this row', 'link');
  await page.getByLabel('Seconds').fill('75');
  await tap('Save');
  await heading('Correct row');
  await page.getByLabel('Minutes').fill('1');
  await page.getByLabel('Seconds').fill('50');
  await tap('Save');
  await page.getByText('This is your best 500 m.').waitFor();
  assert.deepEqual(errors, []);
});

test('every chart matches its entries', options, async () => {
  await begin();
  await tap('Charts', 'link');
  await card('Training per week').waitFor();
  assert.deepEqual(await numbers(card('Training per week')), [
    'Week of Jan 1115 min2 min20 min', 'Week of Jan 420 min4 min25 min', 'Week of Dec 28, 202610 min0 min0 min',
  ]);
  assert.deepEqual(await numbers(card('Saved workout')), ['Tue, Jan 1232 reps', 'Tue, Jan 536 reps', 'Tue, Dec 29, 202630 reps']);
  await page.getByLabel('Exercise', { exact: true }).selectOption({ label: 'Swing' });
  const parts = card('Exercise').locator('.chart-part');
  assert.deepEqual(await numbers(parts.nth(0)), ['Week of Jan 1122 reps', 'Week of Jan 424 reps', 'Week of Dec 28, 202620 reps']);
  assert.deepEqual(await numbers(parts.nth(1)), ['Week of Jan 1125 lb', 'Week of Jan 450 lb', 'Week of Dec 28, 202650 lb']);
  assert.deepEqual(await numbers(card('Rowing')), ['Mon, Jan 111:55.0 /500 m', 'Wed, Jan 61:52.0 /500 m', 'Mon, Jan 42:00.0 /500 m']);
  const running = card('Running').locator('.chart-part');
  assert.deepEqual(await numbers(running.nth(0)), ['Week of Jan 112.00 mi', 'Week of Jan 43.00 mi']);
  assert.deepEqual(await numbers(running.nth(1)), ['Wed, Jan 1310:00 /mi', 'Sun, Jan 108:20 /mi']);
  assert.deepEqual(errors, []);
});

test('tapping a point shows its date and value, and faster is higher', options, async () => {
  await begin();
  await tap('Charts', 'link');
  const rowing = card('Rowing');
  const plot = rowing.locator('.plot');
  await plot.scrollIntoViewIfNeeded();
  const height = async (index) => Number(await plot.locator('.dot:not(.chosen)').nth(index).getAttribute('cy'));
  assert.ok(await height(1) < await height(2) && await height(2) < await height(0));
  const { x, y, height: tall } = await plot.boundingBox();
  await page.touchscreen.tap(x + 45, y + tall / 2);
  assert.equal(await rowing.locator('.chart-value').textContent(), '2:00.0 /500 m');
  assert.equal(await rowing.locator('.chart-when').textContent(), 'Mon, Jan 4');
  await plot.press('ArrowRight');
  assert.equal(await rowing.locator('.chart-value').textContent(), '1:52.0 /500 m');
  await rowing.getByRole('button', { name: '5k', exact: true }).tap();
  await rowing.getByText('Nothing in this time.').waitFor();
  assert.deepEqual(errors, []);
});

test('the time shown and the choices stay after Back', options, async () => {
  const old = slotsWorkout({ id: 'old', startedAt: at('2025-06-10'), reps: [[1, 1]], durationSec: 300 });
  await begin({ sessions: [...SESSIONS, old] });
  await tap('Charts', 'link');
  assert.equal((await numbers(card('Training per week'))).length, 3);
  await tap('All');
  assert.equal((await numbers(card('Training per week'))).length, 4);
  await tap('Today', 'link');
  await heading('Today');
  await page.goBack();
  await heading('History');
  assert.equal(await page.locator('.range [aria-pressed="true"]').textContent(), 'All');
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= 390, `the page is ${width} wide`);
  assert.deepEqual(errors, []);
});

test('one result is a number, not a chart, and an exercise links to its own', options, async () => {
  const [session] = SESSIONS;
  await heading('Today');
  const library = await page.evaluate(() => new Promise((resolve) => {
    const request = indexedDB.open('workout-site-data');
    request.onsuccess = () => {
      const reading = request.result.transaction('exercises').objectStore('exercises').getAll();
      reading.onsuccess = () => { request.result.close(); resolve(reading.result.find(({ name }) => name === 'Pull-Up').id); };
    };
  }));
  const mine = structuredClone(session);
  mine.plan.blocks[0].items[1].exerciseId = library;
  await begin({ sessions: [mine] });
  await open(`library/${library}`, 'Pull-Up');
  await page.getByText('Your history with it').waitFor();
  assert.ok((await text()).includes('10 reps'));
  await tap('See its charts', 'link');
  await heading('History');
  assert.equal(await page.locator('.plot').count(), 0);
  assert.equal(await card('Exercise').locator('select').inputValue(), library);
  assert.equal(await card('Saved workout').locator('.chart-value').textContent(), '30 reps');
  assert.deepEqual(errors, []);
});
