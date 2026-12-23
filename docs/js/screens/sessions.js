// Finished workouts: lines for a list, and one entry. Everything shown comes from the
// entry's own copy, never from the library.
import { formatClock } from '../core/format.js';
import { labelOf } from '../core/library.js';
import { compareWithLast, outcomeText } from '../core/progress.js';
import { describeEntries, describeOutcome, hasEntries, sessionName } from '../core/results.js';
import { BLOCK_TYPES, describeBlock, describeDose, describeLoad } from '../core/workout.js';
import { make } from '../dom.js';
import { goBack } from '../router.js';
import { backButton, deletePart, title } from './parts.js';

// The year is left out when it is this year.
export const showDay = (iso, timeZone, changes = {}) => {
  const isThisYear = new Date(iso).getFullYear() === new Date().getFullYear();
  const options = { weekday: 'short', month: 'short', day: 'numeric', year: isThisYear ? undefined : 'numeric', ...changes };
  try {
    return new Date(iso).toLocaleDateString('en-US', { ...options, timeZone });
  } catch {
    return new Date(iso).toLocaleDateString('en-US', options); // a time zone this browser doesn't know
  }
};
// The Monday of a week, such as 2026-12-21.
export const showWeek = (monday) => showDay(`${monday}T12:00:00Z`, 'UTC', { weekday: undefined });
export const showDate = (iso, timeZone) => showDay(iso, timeZone, { weekday: 'long', month: 'long', year: 'numeric' });
export const showTime = (iso, timeZone) => {
  const options = { dateStyle: 'full', timeStyle: 'short' };
  try {
    return new Date(iso).toLocaleString('en-US', { ...options, timeZone });
  } catch {
    return new Date(iso).toLocaleString('en-US', options);
  }
};

export const sessionDetail = (session) => [
  showDay(session.startedAt, session.timeZone), formatClock(Math.floor(session.durationSec)), session.status === 'partial' ? 'ended early' : '',
].filter(Boolean).join(' · ');

export const sessionRows = (sessions) => make('ul', { class: 'rows' }, sessions.map((session) => make('li', {},
  make('a', { href: `#history/${encodeURIComponent(session.id)}` },
    make('span', { class: 'row-name' }, sessionName(session)),
    make('span', { class: 'row-detail' }, sessionDetail(session))))));

function comparison(session, sessions) {
  const compared = compareWithLast(session, sessions);
  if (!compared) return null;
  const { last, isSame, outcome, lastOutcome, isBest } = compared;
  const day = showDay(last.startedAt, last.timeZone);
  return make('section', {},
    make('h2', {}, 'Compared with last time'),
    ...(isSame
      ? [make('dl', {},
        make('div', {}, make('dt', {}, day), make('dd', {}, outcomeText(lastOutcome))),
        make('div', {}, make('dt', {}, 'This time'), make('dd', {}, outcomeText(outcome)))),
      isBest ? make('p', { class: 'note' }, 'Your best result up to that day.') : null]
      : [make('p', {}, `Its timing or movements have changed since ${day}, so the two aren't compared.`)]));
}

function blockCard(block, result) {
  const itemText = (item, index) => {
    if (hasEntries(block)) return describeEntries(result.entries.filter(({ itemIndex }) => itemIndex === index), item.side);
    return describeDose({ ...item, load: result.loads[index] }, block) || describeLoad(result.loads[index]);
  };
  return make('section', {},
    make('h2', {}, labelOf(BLOCK_TYPES, block.type)),
    make('p', { class: 'muted' }, describeBlock(block)),
    hasEntries(block) ? null : make('p', {}, describeOutcome(block, result)),
    block.type === 'circuit' && !hasEntries(block)
      ? make('p', { class: 'muted' }, result.sets.map(({ rounds, extraReps }, set) =>
        `Set ${set + 1}: ${rounds}${extraReps > 0 ? ` + ${extraReps} reps` : ''}`).join(' · ')) : null,
    block.type === 'forTime' && result.roundSecs.length > 1
      ? make('p', { class: 'muted' }, `Rounds: ${result.roundSecs.map((sec) => formatClock(sec)).join(', ')}`) : null,
    make('ul', { class: 'rows' }, block.items.map((item, index) => make('li', { class: 'session-item' },
      make('span', { class: 'row-name' }, item.exerciseName),
      make('span', { class: 'row-detail' }, itemText(item, index))))));
}

export const sessionScreen = (store) => async ({ id }) => {
  const sessions = await store.readSessions();
  const session = sessions.find((candidate) => candidate.id === decodeURIComponent(id));
  if (!session) {
    return {
      content: make('div', {}, backButton('Back', 'history'), title('Not saved here'),
        make('p', {}, "This workout isn't in the history on this device.")),
    };
  }
  const { workoutId, startedAt, timeZone, durationSec, status, plan, results, effort, note } = session;
  const deleting = deletePart(store, {
    noun: 'workout',
    question: 'Delete this finished workout? Your records and charts are worked out without it. The saved workout itself stays.',
    remove: async () => {
      await store.deleteSession(session.id);
      goBack('history');
    },
  });
  return {
    content: make('div', {},
      backButton('Back', 'history'),
      title(sessionName(session)),
      make('p', { class: 'muted' }, showTime(startedAt, timeZone)),
      make('p', { class: 'result-time' }, formatClock(Math.floor(durationSec))),
      status === 'partial' ? make('p', { class: 'note' }, 'Ended early') : null,
      plan.blocks.map((block, index) => blockCard(block, results[index])),
      effort !== null || note ? make('section', {},
        effort !== null ? make('p', {}, `Effort: ${effort} of 10`) : null,
        note ? make('p', { class: 'session-note' }, note) : null) : null,
      comparison(session, sessions),
      workoutId === null ? null : make('a', {
        class: 'button secondary', href: `#history/charts?show=workout&workout=${encodeURIComponent(workoutId)}`,
      }, 'See its chart'),
      make('a', { class: 'button secondary', href: `#history/${encodeURIComponent(session.id)}/correct` }, 'Correct this workout'),
      deleting),
  };
};
