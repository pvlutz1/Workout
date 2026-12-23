// Runs the milestone 4b checks in a real browser. Skipped without Playwright.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { address, errors, heading, options, page, tap } from './browser-page.mjs';

const item = (exercise, value) => ({
  exercise,
  target: { kind: 'reps', reps: 8 },
  load: value ? { kind: 'kettlebell', count: 1, value, unit: 'lb' } : { kind: 'none' },
  side: 'both',
  slotSec: 60,
});
const answerWith = (...items) => `Here you go!\n\n\`\`\`json\n${JSON.stringify({
  name: 'Mostly pulling',
  note: 'Rest when you need to.',
  blocks: [{ type: 'circuit', pace: 'slots', sets: 5, breakSec: 60, roundsPerSet: 2, items }],
}, null, 2)}\n\`\`\`\nEnjoy.`;
const GOOD = answerWith(item('Pull-Up'), item('Two-Hand Swing', 50));

const allowClipboard = () => page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
const copy = (text) => page.evaluate((copied) => navigator.clipboard.writeText(copied), text);
const box = () => page.getByLabel("Claude's answer");
const itemNames = () => page.locator('.item-toggle .row-name').allTextContents();
const savedCount = () => page.locator('.workout').count();

async function openAsk() {
  await page.goto(`${address}#workouts`);
  await tap('Ask Claude for a workout', 'link');
  await heading('Ask Claude for a workout');
}

test('the copied request holds the library, and Claude\'s answer opens in the builder and can be saved', options, async () => {
  await allowClipboard();
  await openAsk();
  await tap('Copy request');
  await page.getByText(/^Copied\./).waitFor();
  const request = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(request, /Two-Hand Swing/);
  assert.match(request, /WHAT I WANT\n$/);
  await copy(GOOD);
  await tap('Paste workout');
  await heading('New workout');
  await page.getByText('Claude wrote this workout. Check it, then tap Save.').waitFor();
  assert.equal(await page.getByLabel('Name').inputValue(), 'Mostly pulling');
  assert.equal(await page.getByLabel('Note (optional)').inputValue(), 'Rest when you need to.');
  assert.deepEqual(await itemNames(), ['Pull-Up', 'Two-Hand Swing']);
  assert.deepEqual(await page.locator('.item-toggle .row-detail').allTextContents(), ['8 reps · 1:00', '8 reps · 50 lb · 1:00']);
  assert.equal(await page.locator('#estimate').textContent(), 'about 24 min');
  await tap('Save');
  await heading('Workouts');
  await page.reload();
  await page.getByText('Mostly pulling').waitFor();
  await openAsk();
  assert.equal(await box().inputValue(), '');
  assert.deepEqual(errors, []);
});

test('other text, half an answer and the request itself change nothing and stay in the box', options, async () => {
  await allowClipboard();
  await openAsk();
  const NONE = "There is no workout in this text. Copy Claude's whole answer and paste it again.";
  for (const [text, message] of [
    ['Milk, <b>eggs</b>', NONE],
    [GOOD.slice(0, GOOD.length / 2), NONE],
    [await page.locator('#request').inputValue(), "This is the request, not Claude's answer. Copy the answer in the Claude app and paste it here."],
    [GOOD.replace('"both"', '"left"'), "The site can't use one part of this workout: block 1, Pull-Up. Tell Claude about it, then copy the new answer and paste it here."],
  ]) {
    await copy(text);
    await tap('Paste workout');
    await page.waitForFunction((expected) => document.getElementById('answer').value === expected, text);
    await page.getByText(message, { exact: true }).waitFor();
  }
  await page.goto(`${address}#workouts`);
  await heading('Workouts');
  assert.equal(await savedCount(), 0);
  await tap('Build your first workout', 'link'); // not "Continue new workout"
  assert.deepEqual(errors, []);
});

test('text can be pasted by hand when the browser refuses the button', options, async () => {
  await openAsk();
  await page.evaluate(() => {
    const refuse = () => Promise.reject(new DOMException('Refused', 'NotAllowedError'));
    Object.defineProperty(navigator, 'clipboard', { value: { readText: refuse, writeText: refuse } });
  });
  await tap('Copy request');
  await page.getByText(/^The copy didn't work\./).waitFor();
  assert.ok(await page.locator('#request').isVisible());
  await tap('Paste workout');
  await page.getByText(/^Nothing was pasted\./).waitFor();
  await box().fill(GOOD);
  await tap('Use this text');
  await heading('New workout');
  assert.deepEqual(await itemNames(), ['Pull-Up', 'Two-Hand Swing']);
  assert.deepEqual(errors, []);
});

test('a movement that is not in the library can be swapped or added', options, async () => {
  await openAsk();
  await box().fill(answerWith(item('Towel Row'), item('Kettlebell Swing', 50), item('Pull-Up')));
  await tap('Use this text');
  await page.getByText('2 movements are not in your library').waitFor();
  await tap('Open the workout');
  await page.getByText('Choose a movement for each name first.').waitFor();
  const swing = page.getByLabel('Use instead of Kettlebell Swing');
  assert.equal(await swing.locator('optgroup').first().getAttribute('label'), 'Similar');
  await swing.selectOption({ label: 'Two-Hand Swing' });
  await tap('Add Towel Row to the library', 'link');
  await heading('Add an exercise');
  assert.equal(await page.getByLabel('Name').inputValue(), 'Towel Row');
  await page.getByLabel('Intermediate').check();
  await tap('Save');
  await heading('Ask Claude for a workout');
  await page.getByText('1 movement is not in your library').waitFor();
  assert.equal(await swing.locator('option:checked').textContent(), 'Two-Hand Swing');
  await tap('Open the workout');
  await heading('New workout');
  assert.deepEqual(await itemNames(), ['Towel Row', 'Two-Hand Swing', 'Pull-Up']);
  assert.deepEqual(errors, []);
});

test('an unfinished new workout is not replaced without asking', options, async () => {
  await page.goto(`${address}#workouts/new`);
  await page.getByLabel('Name').fill('Half done');
  await openAsk();
  await box().fill(GOOD);
  await tap('Use this text');
  await page.getByText(/^You have a new workout that isn't saved yet, “Half done”\./).waitFor();
  await tap('Keep it and go there');
  await heading('New workout');
  assert.equal(await page.getByLabel('Name').inputValue(), 'Half done');
  await openAsk();
  assert.equal(await box().inputValue(), GOOD);
  await tap('Use this text');
  await tap("Replace it with Claude's");
  await heading('New workout');
  assert.equal(await page.getByLabel('Name').inputValue(), 'Mostly pulling');
  assert.deepEqual(errors, []);
});
