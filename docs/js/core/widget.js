// What the owner's widget is told: the kind and the day of each finished
// workout, and how many there were in each week (SPEC.md section 9c). Nothing
// else about a workout may go in here, because the message leaves the phone.
import { addDays, dayOf, mondayOf } from './days.js';

const VERSION = 1;
const WEEKS = 54; // a year and a bit, for the widget's count of the year
const MOST_DAYS = 40; // keeps the message far below the 4,000 letters the database takes

// The code is the owner's Firebase project and the name of the one document in
// it, as project/name. Whoever knows it can read and write there, so the name is
// long and never in this repository.
export const isWidgetCode = (value) => typeof value === 'string' && /^[a-z][a-z0-9-]{4,28}[a-z0-9]\/[A-Za-z0-9_-]{20,64}$/.test(value);
export const isWidgetCodeOrNull = (value) => value === null || isWidgetCode(value);

const usesKettlebell = ({ plan }) => plan.blocks.some(({ items }) => items.some(({ load, equipment }) =>
  load?.kind === 'kettlebell' || (equipment ?? []).includes('kettlebell')));

// The request that puts the message there, or removes it when it is null.
export function widgetRequest(code, message) {
  const [project, name] = code.split('/');
  const database = `projects/${project}/databases/(default)/documents`;
  const document = `${database}/widget/${name}`;
  const write = message === null ? { delete: document }
    : { update: { name: document, fields: { message: { stringValue: JSON.stringify(message) } } } };
  return { url: `https://firestore.googleapis.com/v1/${database}:commit`, body: JSON.stringify({ writes: [write] }) };
}

export function widgetMessage({ sessions, rows, runs }, changedAt, today) {
  const done = [
    ...sessions.map((session) => ({ session, kind: usesKettlebell(session) ? 'kettlebell' : 'bodyweight' })),
    ...rows.map((session) => ({ session, kind: 'row' })),
    ...runs.map((session) => ({ session, kind: 'run' })),
  ].sort((a, b) => a.session.startedAt.localeCompare(b.session.startedAt))
    .map(({ session, kind }) => [dayOf(session), kind]);

  const thisMonday = mondayOf(today);
  const firstMonday = addDays(thisMonday, -7 * (WEEKS - 1));
  const weeks = {};
  for (const [day] of done) {
    const monday = mondayOf(day);
    if (monday >= firstMonday) weeks[monday] = (weeks[monday] ?? 0) + 1;
  }
  // Last week too, for a widget in another time zone around midnight.
  const days = done.filter(([day]) => day >= addDays(thisMonday, -7)).slice(-MOST_DAYS);
  return { v: VERSION, at: changedAt, weeks, days };
}
