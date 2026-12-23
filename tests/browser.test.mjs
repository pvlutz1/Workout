// Runs the milestone 3 checks in a real browser, at iPhone size. It needs
// Playwright, which isn't part of this project, and is skipped without it.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { after, before, beforeEach, test } from 'node:test';
import { server } from '../tools/serve.mjs';

let playwright = null;
try {
  playwright = createRequire(import.meta.url)('playwright');
} catch {
  // Skipped below.
}
const options = { skip: playwright ? false : 'Playwright is not installed' };

let browser;
let page;
let address;
let errors;

before(async () => {
  if (!playwright) return;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  address = `http://127.0.0.1:${server.address().port}/`;
  browser = await playwright.chromium.launch();
});

after(async () => {
  await browser?.close();
  server.close();
});

beforeEach(async () => {
  if (!playwright) return;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  page = await context.newPage();
  page.setDefaultTimeout(5000);
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(address);
});

const tap = (name, role = 'button') => page.getByRole(role, { name, exact: true }).tap();
const rowNames = () => page.locator('.rows .row-name').allTextContents();
const heading = (name) => page.getByRole('heading', { level: 1, name, exact: true }).waitFor();
const openLibrary = async () => {
  await page.goto(`${address}#library`);
  await heading('Library');
};
const openSettings = async () => {
  await page.goto(`${address}#settings`);
  await heading('Settings');
};

async function addExercise(name, level = 'Expert') {
  await openLibrary();
  await tap('+ Add', 'link');
  await heading('Add an exercise');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel(level).check();
  await tap('Save');
  await heading(name);
}

async function exportBackup() {
  const download = page.waitForEvent('download');
  await tap('Export backup');
  const file = await download;
  assert.match(file.suggestedFilename(), /^workout-backup-\d{4}-\d\d-\d\d\.json$/);
  return readFile(await file.path());
}

const chooseBackup = (buffer) =>
  page.locator('#backup-file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer });

test('search and filters find the two-hand swing', options, async () => {
  await tap('Open the library', 'link');
  await page.getByText('90 movements').waitFor();
  await page.getByRole('searchbox').fill('swing');
  await tap('Kettlebell');
  await tap('Beginner');
  assert.deepEqual(await rowNames(), ['Two-Hand Swing']);
  await page.getByRole('searchbox').fill('zzz');
  await page.getByText('Nothing matches.').waitFor();
  await tap('Clear filters');
  assert.equal((await rowNames()).length, 90);
  assert.deepEqual(errors, []);
});

test('a changed level and an added exercise survive reopening the site', options, async () => {
  await addExercise('Towel Row');
  await openLibrary();
  await page.getByRole('link', { name: /^Plank/ }).tap();
  await heading('Plank');
  await tap('Expert');
  await page.locator('[aria-pressed="true"]', { hasText: 'Expert' }).waitFor();
  await page.reload();
  await heading('Plank');
  assert.equal(await page.locator('[aria-pressed="true"]').textContent(), 'Expert');
  await openLibrary();
  assert.ok((await rowNames()).includes('Towel Row'));
  assert.deepEqual(errors, []);
});

test('replacing with a backup brings back a deleted exercise', options, async () => {
  await addExercise('Towel Row');
  await openSettings();
  const backup = await exportBackup();
  await page.getByText(/^Last backup: /).waitFor();
  await openLibrary();
  await page.getByRole('link', { name: /^Towel Row/ }).tap();
  await tap('Delete');
  await page.getByText('Deleted Towel Row.').waitFor();
  assert.ok(!(await rowNames()).includes('Towel Row'));
  await openSettings();
  await chooseBackup(backup);
  await page.getByText('91 exercises in the library, 1 added by you and 0 changed by you. 0 deleted.').waitFor();
  await tap('Replace everything');
  await page.getByText(/You can't undo it/).waitFor();
  await tap('Replace everything');
  await page.getByText('Done. Everything now matches the backup.').waitFor();
  await openLibrary();
  assert.ok((await rowNames()).includes('Towel Row'));
  assert.deepEqual(errors, []);
});

test('a damaged backup changes nothing and shows the error', options, async () => {
  await addExercise('Towel Row');
  await openSettings();
  const backup = await exportBackup();
  for (const damaged of [backup.subarray(0, backup.length / 2), Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(0)]) {
    await chooseBackup(damaged);
    await page.getByText("This isn't a workout backup, or it is damaged. Nothing was changed.").waitFor();
    assert.equal(await page.getByRole('button', { name: 'Merge' }).count(), 0);
  }
  await openLibrary();
  assert.equal((await rowNames()).length, 91);
  assert.deepEqual(errors, []);
});

test('undo and the deleted list both restore an exercise', options, async () => {
  for (const restore of [
    () => tap('Undo'),
    async () => {
      await openSettings();
      await tap('Restore Plank');
      await page.getByText('Nothing is deleted.').waitFor();
      await openLibrary();
    },
  ]) {
    await openLibrary();
    await page.getByRole('link', { name: /^Plank/ }).tap();
    await tap('Delete');
    const notice = await page.getByText('Deleted Plank.').boundingBox();
    assert.ok(notice.y > 0 && notice.y < 844, 'the undo notice is on the screen');
    await restore();
    await page.getByText('90 movements').waitFor();
  }
  assert.deepEqual(errors, []);
});

test('the form asks for what is missing and warns about a name already used', options, async () => {
  await openLibrary();
  await tap('+ Add', 'link');
  await heading('Add an exercise');
  await tap('Save');
  await page.getByText('Enter a name.').waitFor();
  await page.getByText('Choose a level.').waitFor();
  await page.getByLabel('Name').fill('push up');
  await page.getByText('You already have “Push-Up”.').waitFor();
  await tap('Cancel');
  await heading('Library');
  assert.deepEqual(errors, []);
});

test('typed names and backup text are shown as text, not run as HTML', options, async () => {
  const name = '<img src=x onerror=alert(1)>';
  await addExercise(name);
  assert.equal(await page.locator('#page img').count(), 0);
  assert.deepEqual(errors, []);
});

test('a failed save keeps the form and works on the second try', options, async () => {
  await openLibrary();
  await tap('+ Add', 'link');
  await heading('Add an exercise');
  await page.getByLabel('Name').fill('Towel Row');
  await page.getByLabel('Expert').check();
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function failOnce() {
      IDBObjectStore.prototype.put = put;
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });
  await tap('Save');
  await page.getByText("This wasn't saved.").waitFor();
  assert.equal(await page.getByLabel('Name').inputValue(), 'Towel Row');
  const problem = await page.getByRole('button', { name: 'Try again' }).boundingBox();
  assert.ok(problem.y > 0 && problem.y < 844, 'the message is on the screen');
  await tap('Try again');
  await heading('Towel Row');
});

test('a failed delete at the bottom of a page shows its message on the screen', options, async () => {
  await openLibrary();
  await page.getByRole('link', { name: /^Pull-Up/ }).tap();
  await heading('Pull-Up');
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => { throw new DOMException('Full', 'QuotaExceededError'); };
  });
  await tap('Delete');
  await page.getByText("This wasn't saved.").waitFor();
  const problem = await page.getByText("This wasn't saved.").boundingBox();
  assert.ok(problem.y > 0 && problem.y < 844);
});

test('leaving the tests stops the timer', options, async () => {
  await openSettings();
  await tap('Open the tests', 'link');
  await tap('Start timer');
  await page.getByText(/^Part 1 of 6/).waitFor();
  await tap('‹ Settings');
  await heading('Settings');
  await tap('Open the tests', 'link');
  await page.getByText('Stopped', { exact: true }).waitFor();
  assert.deepEqual(errors, []);
});
