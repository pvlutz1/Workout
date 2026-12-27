// What the owner's widget is told: the kind and the day of each finished
// workout, and how many there were in each week (SPEC.md section 9c). Nothing
// else about a workout may go in here, because the message leaves the phone.
import { addDays, dayOf, mondayOf } from './days.js';

const VERSION = 1;
const WEEKS = 54; // a year and a bit, for the widget's count of the year
const MOST_DAYS = 40; // keeps the message far below the 4,096 bytes ntfy.sh takes

// The code is the name of the place on ntfy.sh. Whoever knows it can read and
// write there, so it is long and never in this repository.
export const isWidgetCode = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{20,64}$/.test(value);
export const isWidgetCodeOrNull = (value) => value === null || isWidgetCode(value);

const usesKettlebell = ({ plan }) => plan.blocks.some(({ items }) => items.some(({ load, equipment }) =>
  load?.kind === 'kettlebell' || (equipment ?? []).includes('kettlebell')));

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
