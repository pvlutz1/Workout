// Offline use and updates, in a real browser, with a copy of the site that the
// tests change like a release does. Airplane mode and closing the site on the
// iPhone need the owner.
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildServiceWorker } from '../tools/build-offline.mjs';
import { createSiteServer } from '../tools/serve.mjs';
import { browser, options } from './browser-page.mjs';
import { gpx, slotsWorkout, steady } from './helpers.mjs';

const DOCS = fileURLToPath(new URL('../docs', import.meta.url));
let folder;
let site;
let home;
let context;
let phone;
let port;

async function startServer() {
  site = createSiteServer(folder);
  await new Promise((resolve) => site.listen(port ?? 0, '127.0.0.1', resolve));
  port = site.address().port;
  home = `http://127.0.0.1:${port}/`;
}
async function stopServer() {
  site.closeAllConnections();
  await new Promise((resolve) => site.close(resolve));
}
async function release(version, changes = {}) {
  await writeFile(join(folder, 'js/version.js'), `export const VERSION = '${version}';\n`);
  for (const [path, content] of Object.entries(changes)) await writeFile(join(folder, path), content);
  await writeFile(join(folder, 'sw.js'), await buildServiceWorker(folder));
}
const read = (path) => readFile(join(folder, path), 'utf8');

async function openSite(route = 'today') {
  phone = await context.newPage();
  phone.setDefaultTimeout(8000);
  await phone.goto(`${home}#${route}`);
  await phone.locator('h1').first().waitFor();
}
async function reopen(route) { // like closing the site and tapping its icon
  await phone.close();
  await openSite(route);
}
// Waits until the browser has a worker in this state: 'active' or 'waiting'.
async function has(state) {
  for (let tries = 0; tries < 100; tries += 1) {
    if (await phone.evaluate(async (name) => Boolean((await navigator.serviceWorker.getRegistration())?.[name]), state)) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail(`no ${state} worker`);
}
const stored = () => has('active');
const waiting = () => has('waiting');
const tap = (name, role = 'button') => phone.getByRole(role, { name, exact: true }).tap();
const showAgain = () => phone.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
const offered = () => phone.locator('#update-button').isVisible();
async function version() {
  await phone.goto(`${home}#settings`);
  return phone.getByText(/^Version \d/).textContent();
}
const save = (store, record) => phone.evaluate(([name, value]) => new Promise((resolve) => {
  const request = indexedDB.open('workout-site-data');
  request.onsuccess = () => {
    const transaction = request.result.transaction(name, 'readwrite');
    transaction.objectStore(name).put(value);
    transaction.oncomplete = () => { request.result.close(); resolve(); };
  };
}), [store, record]);

beforeEach(async () => {
  if (options.skip) return;
  port = undefined;
  folder = await mkdtemp(join(tmpdir(), 'workout-site-'));
  await cp(DOCS, folder, { recursive: true });
  await release('1.0.0');
  await startServer();
  context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
});
afterEach(async () => {
  if (options.skip) return;
  await context.close();
  if (site.listening) await stopServer();
  await rm(folder, { recursive: true });
});

test('sw.js lists the site as it is now', async () => {
  assert.equal(await readFile(join(DOCS, 'sw.js'), 'utf8'), await buildServiceWorker(), 'run: node tools/build-offline.mjs');
});

test('without a connection it opens, plays and logs a workout, and imports a run', options, async () => {
  await openSite();
  await stored();
  await save('workouts', {
    id: 'w1', name: 'Short', note: '', createdAt: '2027-01-01T10:00:00.000Z', updatedAt: '2027-01-01T10:00:00.000Z', deletedAt: null,
    blocks: [{ id: 'b1', type: 'forTime', rounds: 1, items: [{ exerciseId: 'x', exerciseName: 'Swing', target: { kind: 'reps', reps: 5 }, load: { kind: 'none' }, side: 'both' }] }],
  });
  await stopServer();
  await reopen();
  await tap('Start Short');
  await phone.getByRole('button', { name: 'Finish' }).tap({ timeout: 9000 });
  await tap('Save to history');
  await phone.getByRole('button', { name: 'Delete workout' }).waitFor();
  await phone.goto(`${home}#today`);
  await phone.locator('#run-files').setInputFiles([{ name: 'a.gpx', mimeType: 'application/octet-stream', buffer: Buffer.from(gpx(steady(0, 600))) }]);
  await phone.getByText('1 imported', { exact: true }).waitFor();
  await phone.goto(`${home}#history`);
  await phone.reload();
  await phone.locator('.rows li').nth(1).waitFor();
  await phone.goto(`${home}#settings`);
  await phone.getByText('It is stored on this device and works without a connection.').waitFor();
  await tap('Check for an update');
  await phone.getByText(/^The update couldn't be downloaded/).waitFor();
});

test('a new version is offered, installs with one tap and keeps the data', options, async () => {
  await openSite();
  await stored();
  await reopen();
  await save('sessions', slotsWorkout({ id: 's1', startedAt: '2027-01-05T10:00:00.000Z', reps: [[5, 5]] }));
  assert.equal(await offered(), false);
  await release('1.0.1');
  await showAgain();
  await phone.getByText('Update ready').waitFor();
  assert.equal(await phone.evaluate(() => fetch('js/version.js').then((answer) => answer.text())), "export const VERSION = '1.0.0';\n");
  await Promise.all([phone.waitForEvent('load'), tap('Update now')]);
  assert.equal(await version(), 'Version 1.0.1');
  assert.equal(await offered(), false);
  await phone.goto(`${home}#history`);
  await phone.getByText('Test circuit').waitFor();
  assert.equal((await phone.evaluate(() => caches.keys())).length, 1);
  await stopServer();
  await phone.reload();
  assert.equal(await version(), 'Version 1.0.1');
});

test('closing and opening the site also brings the new version', options, async () => {
  await openSite();
  await stored();
  await reopen();
  await release('1.0.1');
  await reopen();
  await waiting();
  await reopen();
  await phone.goto(`${home}#settings`);
  await phone.getByText('Version 1.0.1').waitFor();
});

test('an update is not offered during a workout', options, async () => {
  await openSite();
  await stored();
  await reopen('row');
  await tap('Start');
  await phone.locator('.player').waitFor();
  await release('1.0.1');
  await showAgain();
  await waiting();
  assert.equal(await offered(), false);
  await phone.goto(`${home}#today`);
  await phone.getByText('Unfinished row').waitFor();
  assert.equal(await offered(), false);
  await tap('Discard');
  await tap('Yes, discard it');
  await tap('Workouts', 'link');
  await phone.getByText('Update ready').waitFor();
});

test('a release that is only half there is not installed, and is tried again', options, async () => {
  await openSite();
  await stored();
  await reopen('settings');
  await release('1.0.1');
  const css = await read('css/app.css');
  await writeFile(join(folder, 'css/app.css'), `${css}\n/* old copy */`);
  await tap('Check for an update');
  await phone.getByText(/^The update couldn't be downloaded/).waitFor();
  assert.equal(await offered(), false);
  await writeFile(join(folder, 'css/app.css'), css);
  await tap('Check for an update');
  await phone.getByText('An update is ready. Tap Update now at the top of the screen.').waitFor();
  assert.equal(await offered(), true);
});

test('a version that does not start can still be replaced', options, async () => {
  await release('1.0.1', { 'js/app.js': 'throw new Error("broken");\n' });
  phone = await context.newPage();
  await phone.goto(home);
  await stored();
  await phone.reload();
  await release('1.0.2', { 'js/app.js': await readFile(join(DOCS, 'js/app.js'), 'utf8') });
  await showAgain();
  await Promise.all([phone.waitForEvent('load'), tap('Update now')]);
  assert.equal(await version(), 'Version 1.0.2');
});
