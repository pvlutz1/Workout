import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { isWidgetCode, widgetMessage, widgetRequest } from '../docs/js/core/widget.js';
import { createStore } from '../docs/js/data/store.js';
import { createWidgetLink } from '../docs/js/widget-link.js';
import { finishedRow, finishedWorkout, memoryDatabase, NO_WEIGHT, planItem, slotsWorkout } from './helpers.mjs';

const CODE = 'made-up-project/made-up-name-for-tests-only';
const CHANGED = '2026-12-27T18:00:00.000Z';
const pullUps = (id, startedAt, changes) => finishedWorkout({
  id, startedAt, results: [], blocks: [{ id: 'b1', items: [planItem('Pull-Up', { load: NO_WEIGHT, equipment: ['pullupBar'] })] }], ...changes,
});
const swings = (id, startedAt) => slotsWorkout({ id, startedAt, reps: [[10, 5]] });
const run = (id, startedAt, changes) => ({ id, startedAt, timeZone: 'UTC', note: 'by the river', distanceMeters: 5000, ...changes });

test('tells the kind and day of this week and last week, and a count for each week', () => {
  const message = widgetMessage({
    sessions: [swings('s1', '2026-12-21T10:00:00Z'), pullUps('s2', '2026-12-23T10:00:00Z'), swings('s3', '2026-12-13T10:00:00Z')],
    rows: [finishedRow('r1', '2026-12-20T10:00:00Z', 120)],
    runs: [run('n1', '2026-12-27T10:00:00Z')],
  }, CHANGED, '2026-12-27');
  assert.deepEqual(message, {
    v: 1, at: CHANGED,
    weeks: { '2026-12-07': 1, '2026-12-14': 1, '2026-12-21': 3 },
    days: [['2026-12-20', 'row'], ['2026-12-21', 'kettlebell'], ['2026-12-23', 'bodyweight'], ['2026-12-27', 'run']],
  });
});

test('nothing but kinds and days leaves the phone', () => {
  const text = JSON.stringify(widgetMessage({
    sessions: [pullUps('s1', '2026-12-23T10:00:00Z', { name: 'Private name', note: 'Private note' })],
    rows: [], runs: [run('n1', '2026-12-27T10:00:00Z')],
  }, CHANGED, '2026-12-27'));
  for (const secret of ['Private', 'river', 'Pull-Up', '5000', 'UTC', 's1', 'n1']) assert.ok(!text.includes(secret), secret);
});

test('the day is the one where the workout was done', () => {
  const late = pullUps('s1', '2026-12-28T03:00:00Z', { timeZone: 'America/New_York' }); // Sunday at 10 PM
  const { weeks, days } = widgetMessage({ sessions: [late], rows: [], runs: [] }, CHANGED, '2026-12-28');
  assert.deepEqual([weeks, days], [{ '2026-12-21': 1 }, [['2026-12-27', 'bodyweight']]]);
});

test('years of daily training still fit in one message', () => {
  const sessions = Array.from({ length: 2000 }, (_, index) =>
    swings(`s${index}`, new Date(Date.parse('2026-12-27T20:00:00Z') - index * 8 * 3600e3).toISOString()));
  const message = widgetMessage({ sessions, rows: [], runs: [] }, CHANGED, '2026-12-27');
  assert.equal(Object.keys(message.weeks).length, 54);
  assert.equal(message.days.at(-1)[0], '2026-12-27');
  assert.ok(JSON.stringify(message).length < 3000);
});

test('a code is long and names a project and a document', () => {
  assert.ok(isWidgetCode(CODE));
  for (const wrong of ['', 'short', `${CODE} `, `${CODE}/x`, `${CODE}?a=b`, 'made-up-name-for-tests-only', '../made-up-name-for-tests-only', 'project/short', null, 5]) assert.equal(isWidgetCode(wrong), false);
});

let store;
let link;
let requests;
let answer;
let time;
beforeEach(async () => {
  time = '2026-12-27T18:00:00.000Z';
  requests = [];
  answer = async () => ({ ok: true });
  const saved = new Map();
  store = createStore({ database: memoryDatabase(), now: () => time });
  await store.start();
  link = createWidgetLink({
    store, now: () => new Date(time), timeZone: () => 'UTC',
    storage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) },
    send: (url, options) => {
      requests.push({ url, ...options });
      return answer();
    },
  });
});
const sentIn = ({ body }) => JSON.parse(JSON.parse(body).writes[0].update.fields.message.stringValue);
const finish = (id) => store.finishActive(() => swings(id, time));

test('sends nothing without a code, and nothing from a copy with no saved data', async () => {
  await finish('s1');
  assert.equal(await link.sendIfDue(), 'off');
  assert.equal(await link.sendNow(), 'off');
  const empty = createStore({ database: memoryDatabase(), now: () => time });
  await empty.changeWidgetCode(CODE);
  const other = createWidgetLink({ store: empty, storage: { getItem: () => null, setItem() {} }, send: () => assert.fail('sent') });
  assert.equal(await other.sendNow(), 'empty');
  assert.equal(requests.length, 0);
});

test('sends each change once, and again when the message is getting old', async () => {
  await store.changeWidgetCode(CODE);
  await finish('s1');
  assert.equal(await link.sendIfDue(), 'sent');
  assert.equal(requests[0].url, 'https://firestore.googleapis.com/v1/projects/made-up-project/databases/(default)/documents:commit');
  assert.equal(sentIn(requests[0]).at, time);
  assert.equal(await link.sendIfDue(), 'off');
  time = '2026-12-27T19:00:00.000Z';
  await finish('s2');
  assert.equal(await link.sendIfDue(), 'sent');
  assert.equal(sentIn(requests[1]).weeks['2026-12-21'], 2);
  time = '2026-12-27T22:30:00.000Z';
  assert.equal(await link.sendIfDue(), 'sent');
  assert.equal(link.lastSentAt(CODE), time);
  assert.equal(requests.length, 3);
});

test('a failure is not taken for sent, so the next try sends it', async () => {
  await store.changeWidgetCode(CODE);
  await finish('s1');
  answer = async () => { throw new Error('offline'); };
  assert.equal(await link.sendIfDue(), 'failed');
  answer = async () => ({ ok: false });
  assert.equal(await link.sendIfDue(), 'failed');
  assert.equal(link.lastSentAt(CODE), null);
  answer = async () => ({ ok: true });
  assert.equal(await link.sendIfDue(), 'sent');
});

test('disconnecting removes the document, and says when that failed', async () => {
  assert.equal(await link.remove(CODE), true);
  const document = 'projects/made-up-project/databases/(default)/documents/widget/made-up-name-for-tests-only';
  assert.deepEqual(JSON.parse(requests[0].body), { writes: [{ delete: document }] });
  assert.equal(JSON.parse(widgetRequest(CODE, {}).body).writes[0].update.name, document);
  answer = async () => ({ ok: false, status: 403 });
  assert.equal(await link.remove(CODE), false);
});

test('the store says when something was saved, and the code does not count as a change', async () => {
  let changes = 0;
  const told = createStore({ database: memoryDatabase(), now: () => time, onChange: () => { changes += 1; } });
  await told.changeWidgetCode(CODE);
  assert.equal(changes, 0);
  assert.equal((await told.readSettings()).lastChangeAt, null);
  await told.finishActive(() => swings('s1', time));
  await told.deleteSession('s1');
  assert.equal(changes, 2);
});
