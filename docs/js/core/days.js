// Dates and weeks. Every entry belongs to the day it had where it was done, so
// weeks stay the same after traveling. Weeks run from Monday to Sunday.

// The date of an entry, such as '2026-12-20'.
export function dayOf({ startedAt, timeZone }) {
  const write = (options) => {
    const parts = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: '2-digit', day: '2-digit', ...options })
      .formatToParts(new Date(startedAt));
    const [year, month, day] = ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type).value);
    return `${year}-${month}-${day}`;
  };
  try {
    return write({ timeZone });
  } catch {
    return write({}); // a time zone this browser doesn't know
  }
}

const toDay = (date) => date.toISOString().slice(0, 10);
const toDate = (day) => new Date(`${day}T00:00:00Z`);

export function addDays(day, count) {
  const date = toDate(day);
  date.setUTCDate(date.getUTCDate() + count);
  return toDay(date);
}

export const mondayOf = (day) => addDays(day, -((toDate(day).getUTCDay() + 6) % 7));

export function monthsBefore(day, months) {
  const date = toDate(day);
  const wanted = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() - months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(wanted, lastDay));
  return toDay(date);
}
