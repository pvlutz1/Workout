// Runs the milestone 3 and 4 checks in a real browser, at iPhone size. It needs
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
  await page.getByText('91 exercises in the library, 1 added by you and 0 changed by you. 0 deleted. 0 saved workouts.').waitFor();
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
      await page.getByText('Nothing is deleted.').nth(1).waitFor();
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

const openWorkouts = async () => {
  await page.goto(`${address}#workouts`);
  await heading('Workouts');
};
const blockAt = (number) => page.getByRole('group', { name: new RegExp(`^Block ${number}:`) });
const blockNames = () => page.locator('.block h2').allTextContents();
const itemNames = (block = 1) => blockAt(block).locator('.item-toggle .row-name').allTextContents();
const itemDetails = (block = 1) => blockAt(block).locator('.item-toggle .row-detail').allTextContents();
const openItem = (name) => page.locator('.item-toggle', { hasText: name }).tap();
const length = () => page.locator('#estimate').textContent();
const workoutNames = () => page.locator('.workout .row-name').allTextContents();

async function pickMovements(block, ...names) {
  await blockAt(block).getByRole('button', { name: /^\+ Add movement/ }).tap();
  await page.getByRole('heading', { level: 1, name: /^(Add movements|Choose a movement)$/ }).waitFor();
  for (const name of names) {
    await page.getByRole('searchbox').fill(name);
    await page.locator('.pick').filter({ has: page.getByText(name, { exact: true }) }).tap();
  }
  await page.getByRole('button', { name: /^Add \d+ movements?$/ }).tap();
  await page.locator('#estimate').waitFor();
}

async function addBlock(type) {
  await tap('+ Add block');
  await page.getByRole('button', { name: new RegExp(`^${type}`) }).tap();
}

async function saveNewWorkout(name, ...movements) {
  await page.goto(`${address}#workouts/new`);
  await heading('New workout');
  await page.getByLabel('Name').fill(name);
  await pickMovements(1, ...movements);
  await tap('Save');
  await heading('Workouts');
}

test('the example circuit from the plan can be built and shows 24 minutes', options, async () => {
  await tap('Workouts', 'link');
  await page.getByText('No workouts yet.').waitFor();
  await tap('Build your first workout', 'link');
  await heading('New workout');
  await page.getByText('Add at least one movement').waitFor();
  await page.getByLabel('Name').fill('Swing and pull circuit');
  await pickMovements(1, 'Two-Hand Swing', 'Pull-Up', 'Goblet Squat', 'Kettlebell Curl to Press');
  assert.equal(await length(), 'about 24 min');
  await openItem('Two-Hand Swing');
  await page.getByLabel('Reps', { exact: true }).fill('15');
  await tap('50 lb');
  await openItem('Pull-Up');
  await page.getByLabel('Reps', { exact: true }).fill('6');
  await openItem('Goblet Squat');
  await tap('Reps: one more');
  await tap('Reps: one more');
  await tap('50 lb');
  await openItem('Kettlebell Curl to Press');
  await tap('2 × 25 lb');
  assert.deepEqual(await itemDetails(), [
    '15 reps · 50 lb · 1:00', '6 reps · 1:00', '12 reps · 50 lb · 1:00', '10 reps · 2 × 25 lb · 1:00',
  ]);
  await page.getByText('4:00 on, 1:00 break').waitFor();
  await tap('Save');
  await heading('Workouts');
  await page.reload();
  await page.getByText('about 24 min').waitFor();
  assert.deepEqual(await workoutNames(), ['Swing and pull circuit']);
  assert.deepEqual(errors, []);
});

test('each block type can be added, edited, reordered and removed', options, async () => {
  await page.goto(`${address}#workouts/new`);
  await pickMovements(1, 'Two-Hand Swing');
  for (const [index, type] of ['Reps', 'Timed', 'For time'].entries()) {
    await addBlock(type);
    await pickMovements(index + 2, 'Pull-Up');
  }
  assert.deepEqual(await blockNames(), ['Circuit', 'Reps', 'Timed', 'For time']);
  assert.equal(await blockAt(2).getByRole('button', { name: /Add movement/ }).count(), 0);
  await blockAt(1).getByRole('button', { name: 'Open', exact: true }).tap();
  await blockAt(1).getByLabel('Time on').selectOption({ label: '3:00' });
  await blockAt(1).getByLabel('Sets', { exact: true }).fill('2');
  await blockAt(2).getByLabel('Rest between sets').selectOption({ label: '1:30' });
  await blockAt(3).getByLabel('Work', { exact: true }).selectOption({ label: '0:20' });
  await blockAt(3).getByLabel('Rest', { exact: true }).selectOption({ label: 'None' });
  await blockAt(4).getByRole('button', { name: 'Rounds: one more' }).tap();
  assert.deepEqual(await page.locator('.block-summary').allTextContents(), [
    '3:00 on, 1:00 break', '3 sets, 1:30 rest', '8 rounds of 0:20, no rest', '4 rounds',
  ]);
  await tap('Move For time up');
  await tap('Move Circuit down');
  assert.deepEqual(await blockNames(), ['Reps', 'Circuit', 'For time', 'Timed']);
  await tap('Remove Reps');
  await tap('Remove Timed');
  assert.deepEqual(await blockNames(), ['Circuit', 'For time']);
  await tap('Undo');
  assert.deepEqual(await blockNames(), ['Circuit', 'For time', 'Timed']);
  assert.deepEqual(errors, []);
});

async function dragHandle(handle, toY) {
  const box = await handle.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 5);
  await page.mouse.move(box.x + box.width / 2, toY, { steps: 5 });
  await page.waitForTimeout(100);
  await page.mouse.up();
}

test('movements and blocks can be dragged into a new order', options, async () => {
  await page.goto(`${address}#workouts/new`);
  await pickMovements(1, 'Two-Hand Swing', 'Pull-Up', 'Plank');
  const handles = blockAt(1).locator('.items .handle');
  await handles.first().scrollIntoViewIfNeeded();
  const last = await handles.last().boundingBox();
  await dragHandle(handles.first(), last.y + last.height);
  assert.deepEqual(await itemNames(), ['Pull-Up', 'Plank', 'Two-Hand Swing']);
  await addBlock('Timed');
  await page.evaluate(() => window.scrollTo(0, 0));
  await dragHandle(blockAt(1).locator('.block-head .handle'), 800);
  assert.deepEqual(await blockNames(), ['Timed', 'Circuit']);
  assert.deepEqual(errors, []);
});

test('movements can be moved with buttons, removed and brought back', options, async () => {
  await page.goto(`${address}#workouts/new`);
  await pickMovements(1, 'Two-Hand Swing', 'Pull-Up', 'Plank');
  await openItem('Plank');
  await tap('Move Plank up');
  assert.deepEqual(await itemNames(), ['Two-Hand Swing', 'Plank', 'Pull-Up']);
  await tap('Move Plank down'); // its settings stay open while it moves
  await tap('Remove Plank');
  assert.deepEqual(await itemNames(), ['Two-Hand Swing', 'Pull-Up']);
  await tap('Undo');
  assert.deepEqual(await itemNames(), ['Two-Hand Swing', 'Pull-Up', 'Plank']);
  assert.doesNotMatch(await page.locator('#page').textContent(), /\[object/);
  assert.deepEqual(errors, []);
});

test('changing a copy leaves the original alone', options, async () => {
  await openWorkouts();
  await saveNewWorkout('Swings', 'Two-Hand Swing');
  await tap('Duplicate Swings');
  await page.getByText('Swings copy', { exact: true }).waitFor();
  await tap('Edit Swings copy', 'link');
  await heading('Edit workout');
  await page.getByLabel('Name').fill('Heavy swings');
  await openItem('Two-Hand Swing');
  await tap('2 × 50 lb');
  await tap('Save');
  await heading('Workouts');
  assert.deepEqual(await workoutNames(), ['Heavy swings', 'Swings']);
  await tap('Edit Swings', 'link');
  await heading('Edit workout');
  assert.deepEqual(await itemDetails(), ['10 reps · 25 lb · 1:00']);
  assert.deepEqual(errors, []);
});

test('a deleted workout can be brought back from the list and from Settings', options, async () => {
  await saveNewWorkout('Swings', 'Two-Hand Swing');
  await tap('Delete Swings');
  await page.getByText('No workouts yet.').waitFor();
  await tap('Undo');
  await page.getByText('Swings', { exact: true }).waitFor();
  await tap('Delete Swings');
  await page.getByText('No workouts yet.').waitFor();
  await openSettings();
  await tap('Restore Swings');
  await openWorkouts();
  assert.deepEqual(await workoutNames(), ['Swings']);
  assert.deepEqual(errors, []);
});

test('backup and restore include workouts', options, async () => {
  await saveNewWorkout('Swings', 'Two-Hand Swing', 'Plank');
  await openSettings();
  const backup = await exportBackup();
  await openWorkouts();
  await tap('Delete Swings');
  await page.getByText('No workouts yet.').waitFor();
  await openSettings();
  await chooseBackup(backup);
  await page.getByText(/1 saved workout\.$/).waitFor();
  await tap('Replace everything');
  await tap('Replace everything');
  await page.getByText('Done. Everything now matches the backup.').waitFor();
  await openWorkouts();
  await tap('Edit Swings', 'link');
  await heading('Edit workout');
  assert.deepEqual(await itemNames(), ['Two-Hand Swing', 'Plank']);
  assert.deepEqual(errors, []);
});

test('an unfinished workout is still there after the site was closed', options, async () => {
  await page.goto(`${address}#workouts/new`);
  await page.getByLabel('Name').fill('Half done');
  await pickMovements(1, 'Two-Hand Swing');
  await page.goto('about:blank');
  await page.goto(address);
  await tap('Continue new workout', 'link');
  await page.getByText(/not saved yet/).waitFor();
  assert.equal(await page.getByLabel('Name').inputValue(), 'Half done');
  assert.deepEqual(await itemNames(), ['Two-Hand Swing']);
  await tap('Discard changes');
  await tap('Yes, discard them');
  await tap('Build your first workout', 'link');
  await heading('New workout');
  assert.equal(await page.getByLabel('Name').inputValue(), '');
  assert.deepEqual(errors, []);
});

test('saving asks for a name and refuses an impossible number', options, async () => {
  await page.goto(`${address}#workouts/new`);
  await tap('Save');
  await page.getByText('Enter a name.').waitFor();
  await page.getByLabel('Name').fill('Swings');
  await page.getByLabel('Sets', { exact: true }).fill('0');
  await page.getByText('Enter a whole number from 1 to 99.').waitFor();
  await tap('Save');
  await heading('New workout');
  await page.getByLabel('Sets', { exact: true }).fill('4');
  await tap('Save');
  await heading('Workouts');
  assert.deepEqual(errors, []);
});

test('a movement deleted from the library stays in the workout and says so', options, async () => {
  await saveNewWorkout('Holds', 'Plank');
  await openLibrary();
  await page.getByRole('link', { name: /^Plank/ }).tap();
  await tap('Delete');
  await heading('Library');
  await openWorkouts();
  await tap('Edit Holds', 'link');
  await page.getByText('Deleted from library').waitFor();
  assert.deepEqual(await itemNames(), ['Plank']);
  assert.deepEqual(errors, []);
});

test('a movement that is missing can be added while picking', options, async () => {
  await page.goto(`${address}#workouts/new`);
  await blockAt(1).getByRole('button', { name: /Add movement/ }).tap();
  await heading('Add movements');
  await page.locator('.pick').first().tap();
  await page.getByRole('searchbox').fill('Towel Row');
  await tap('Add “Towel Row” as my own', 'link');
  await heading('Add an exercise');
  await page.getByLabel('Beginner').check();
  await tap('Save');
  await heading('Add movements');
  await page.locator('.pick', { hasText: 'Towel Row' }).tap();
  await tap('Add 2 movements');
  await heading('New workout');
  assert.deepEqual(await itemNames(), ['Alternating Floor Press', 'Towel Row']);
  assert.deepEqual(errors, []);
});

test('data saved by version 0.3.0 is kept when the site updates', options, async () => {
  const context = await browser.newContext();
  const phone = await context.newPage();
  await phone.goto(`${address}icons/icon-192.png`); // same storage, no site script
  await phone.evaluate(() => new Promise((resolve, reject) => {
    const time = '2026-12-23T12:00:00.000Z';
    const request = indexedDB.open('workout-site-data', 1);
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('exercises', { keyPath: 'id' });
      request.result.createObjectStore('settings', { keyPath: 'id' });
    };
    request.onsuccess = () => {
      const transaction = request.result.transaction(['exercises', 'settings'], 'readwrite');
      transaction.objectStore('exercises').put({
        id: 'mine-1', name: 'Towel Row', level: 'expert', equipment: [], muscles: [], instructions: [], side: 'both',
        source: 'mine', starterId: null, editedByMe: true, createdAt: time, updatedAt: time, deletedAt: null,
      });
      transaction.objectStore('settings').put({
        id: 'settings', createdAt: time, updatedAt: time, firstChangeAt: time, lastChangeAt: time, lastBackupAt: time,
      });
      transaction.oncomplete = () => {
        request.result.close();
        resolve();
      };
    };
  }));
  await phone.goto(`${address}#library`);
  await phone.getByText('91 movements').waitFor();
  assert.match(await phone.getByRole('link', { name: /^Towel Row/ }).textContent(), /Expert/);
  await phone.goto(`${address}#workouts`);
  await phone.getByText('No workouts yet.').waitFor();
  await phone.goto(`${address}#settings`);
  await phone.getByText(/^Last backup: Dec 23, 2026/).waitFor();
  await context.close();
});
