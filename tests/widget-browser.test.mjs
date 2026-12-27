import assert from 'node:assert/strict';
import { test } from 'node:test';
import { address, browser, errors, heading, options, page, tap } from './browser-page.mjs';

const CODE = 'made-up-project/made-up-name-for-tests-only';
// Stands in for Firebase, so that tests never send anything there.
async function catchMessages(where = page) {
  const messages = [];
  await where.route('https://firestore.googleapis.com/**', (route) => {
    const [write] = JSON.parse(route.request().postData()).writes;
    messages.push(write.delete ? { deleted: true } : JSON.parse(write.update.fields.message.stringValue));
    return route.fulfill({ json: {}, headers: { 'access-control-allow-origin': '*' } });
  });
  return messages;
}
const openSettings = async () => {
  await page.goto(`${address}#settings`);
  await heading('Settings');
};
async function addRun() {
  await page.goto(`${address}#runs/new`);
  await heading('Add a run');
  await tap('5K');
  await page.getByLabel('Minutes').fill('25');
  await tap('Save run');
  await page.waitForURL(/#runs\/[0-9a-f-]{36}$/);
}

test('a connected widget is told about each new run, until it is disconnected', options, async () => {
  const messages = await catchMessages();
  await addRun();
  await openSettings();
  assert.equal(messages.length, 0);
  await page.getByLabel('Widget code').fill('wrong');
  await tap('Connect');
  await page.getByText("This isn't a widget code.").waitFor();
  assert.equal(messages.length, 0);

  await page.getByLabel('Widget code').fill(` ${CODE} `);
  await tap('Connect');
  await page.getByText('Your widget is connected.').waitFor();
  await page.getByText(/^Last sent: /).waitFor();
  assert.deepEqual(messages[0].days.map(([, kind]) => kind), ['run']);

  const next = page.waitForResponse('https://firestore.googleapis.com/**');
  await addRun();
  await next;
  assert.equal(messages.at(-1).days.length, 2);

  await openSettings();
  await tap('Disconnect');
  await page.getByText('Disconnected, and deleted at Google.').waitFor();
  await page.getByLabel('Widget code').waitFor();
  assert.deepEqual(messages.at(-1), { deleted: true });
  const before = messages.length;
  await addRun();
  await page.reload();
  await page.waitForTimeout(300);
  assert.equal(messages.length, before);
  assert.deepEqual(errors, []);
});

test('without a connection the run is saved, and the widget is told the next time', options, async () => {
  const messages = await catchMessages();
  await addRun();
  await openSettings();
  await page.unroute('https://firestore.googleapis.com/**');
  await page.route('https://firestore.googleapis.com/**', (route) => route.abort());
  await page.getByLabel('Widget code').fill(CODE);
  await tap('Connect');
  await page.getByText("It couldn't be sent.").waitFor();
  await page.unroute('https://firestore.googleapis.com/**');
  const later = await catchMessages();
  const sent = page.waitForResponse('https://firestore.googleapis.com/**');
  await page.reload();
  await sent;
  assert.equal(messages.length, 0);
  assert.equal(later[0].days.length, 1);
});

for (const [release, version, more] of [['1.1.1', 6, {}], ['1.2.0', 7, { widgetCode: 'a-code-of-the-older-kind' }]]) test(`data saved by version ${release} is kept when the site updates`, options, async () => {
  const context = await browser.newContext();
  const phone = await context.newPage();
  await phone.goto(`${address}icons/icon-192.png`); // same storage, no site script
  await phone.evaluate(([version, more]) => new Promise((resolve, reject) => {
    const time = '2026-12-23T12:00:00.000Z';
    const request = indexedDB.open('workout-site-data', version);
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      for (const name of ['exercises', 'settings', 'workouts', 'sessions', 'active', 'rows', 'runs', 'routes']) request.result.createObjectStore(name, { keyPath: 'id' });
    };
    request.onsuccess = () => {
      const transaction = request.result.transaction(['settings'], 'readwrite');
      transaction.objectStore('settings').put({
        id: 'settings', createdAt: time, updatedAt: time, firstChangeAt: time, lastChangeAt: time, lastBackupAt: time,
        sound: { mode: 'always', volume: 'low' }, rowUnit: 'km', ...more,
      });
      transaction.oncomplete = () => { request.result.close(); resolve(); };
    };
  }), [version, more]);
  await phone.goto(`${address}#settings`);
  await phone.getByText(/^Last backup: Dec 23, 2026/).waitFor();
  await phone.getByText('The timer beeps even in silent mode').waitFor(); // chosen after the step that changed it
  await phone.getByRole('button', { name: 'Kilometers', pressed: true }).waitFor();
  await phone.getByLabel('Widget code').waitFor();
  const download = phone.waitForEvent('download');
  await phone.getByRole('button', { name: 'Export backup' }).click();
  await phone.locator('#backup-file').setInputFiles(await (await download).path());
  await phone.getByText(/0 runs\.$/).waitFor();
  await context.close();
});
