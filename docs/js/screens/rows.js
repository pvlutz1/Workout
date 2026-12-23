// Rowing: choosing a piece, the bests, and one finished row.
import {
  averageRate, bestResult, bestRow, describeBest, formatReading, formatRowTime, formatSplit, makePiece, pieceName,
  ROW_LIMITS, rowSummary, sortRows, STANDARD_PIECES,
} from '../core/rowing.js';
import { formatMeters, formatTenths } from '../core/format.js';
import { button, make } from '../dom.js';
import { goBack } from '../router.js';
import { choiceField, durationField, optionalField } from './fields.js';
import { backButton, title, trySave } from './parts.js';
import { showDay, showTime } from './sessions.js';
import { startRow } from './start-workout.js';

const CUSTOM = [{ value: 'distance', label: 'Other distance' }, { value: 'time', label: 'Other time' }];
const CHOICES = [...STANDARD_PIECES.map(({ pieceType, label }) => ({ value: pieceType, label })), ...CUSTOM];
const FIRST_METERS = 1000;
const FIRST_SECONDS = 1200;

const levelText = ({ resistance }) => (resistance === null ? '' : `Level ${resistance}`);

function bestLine(rows, { pieceType, label, toSet }) {
  const best = bestRow(rows, pieceType);
  const detail = best
    ? [pieceType === '500m' ? '' : formatSplit(best), levelText(best), showDay(best.startedAt, best.timeZone)].filter(Boolean).join(' · ')
    : toSet;
  return make('li', { class: 'best' },
    make('span', {}, make('span', { class: 'row-name' }, label), make('span', { class: 'row-detail' }, detail)),
    make('span', { class: 'best-value' }, best ? bestResult(best) : '–'));
}

export const rowStartScreen = (store, live) => async () => {
  const rows = sortRows(await store.readRows());
  const [last] = rows;
  // The piece rowed last comes first.
  let type = last?.pieceType ?? STANDARD_PIECES[0].pieceType;
  let meters = type === 'distance' ? last.targetMeters : FIRST_METERS;
  let seconds = type === 'time' ? last.targetSec : FIRST_SECONDS;

  const area = make('div');
  const how = make('p');
  const problem = make('div');
  const piece = () => makePiece(type, type === 'time' ? seconds : meters);

  function showHow() {
    const { targetMeters } = piece();
    how.textContent = targetMeters === null
      ? 'The clock counts down, beeps at the end and stops by itself.'
      : `The clock counts up. Tap Stop when the monitor shows ${formatReading(targetMeters, live.rowUnit())}.`;
  }
  function show() {
    const { min, max } = ROW_LIMITS.targetMeters;
    const custom = {
      distance: () => optionalField({
        label: 'Distance in meters', value: meters, inputmode: 'numeric',
        isGood: (number) => Number.isInteger(number) && number >= min && number <= max,
        problem: `Enter whole meters from ${min} to ${max.toLocaleString('en-US')}.`,
        onchange: (number) => {
          meters = number;
          if (number !== null) showHow();
        },
      }).line,
      time: () => durationField({
        label: 'Time', value: seconds,
        onchange: (number) => { seconds = number; },
      }),
    }[type];
    area.replaceChildren(
      choiceField({
        label: 'Piece', options: CHOICES, value: type, key: 'piece',
        onchange: (value) => {
          type = value;
          meters ??= FIRST_METERS;
          show();
          area.querySelector(`[data-key="piece-${value}"]`).focus();
        },
      }),
      ...(custom ? [custom()] : []));
    showHow();
  }
  show();

  let busy = false;
  // Not awaited first: the sound needs the tap itself.
  const start = () => {
    if (busy) return;
    const input = area.querySelector('input');
    if (input && (meters === null || input.getAttribute('aria-invalid') === 'true')) {
      input.focus();
      return;
    }
    busy = true;
    startRow(store, live, problem, piece()).finally(() => { busy = false; });
  };

  return {
    keepScroll: true,
    content: make('div', {},
      backButton('Today', 'today'),
      title('Row'),
      make('section', {}, area, how, problem, button('Start', start)),
      make('section', {},
        make('h2', {}, 'Your bests'),
        make('ul', { class: 'bests' }, STANDARD_PIECES.map((each) => bestLine(rows, each))),
        make('p', { class: 'muted' }, 'Only compare these with rows on this machine.')),
      rows.length > 0 ? make('section', {},
        make('h2', {}, 'Finished rows'),
        make('ul', { class: 'rows' }, rows.map((row) => make('li', {},
          make('a', { href: `#row/${encodeURIComponent(row.id)}` },
            make('span', { class: 'row-name' }, `${pieceName(row)} · ${showDay(row.startedAt, row.timeZone)}`),
            make('span', { class: 'row-detail' }, rowSummary(row))))))) : null),
  };
};

export const rowScreen = (store) => async ({ id }) => {
  const rows = await store.readRows();
  const row = rows.find((candidate) => candidate.id === decodeURIComponent(id));
  if (!row) {
    return {
      content: make('div', {}, backButton('Back', 'row'), title('Not saved here'),
        make('p', {}, "This row isn't saved on this device.")),
    };
  }
  const { startedAt, timeZone, distanceMeters, strokes, pausedSec, note } = row;
  const isBest = bestRow(rows, row.pieceType) === row;
  const verdict = isBest
    ? `This is your best ${pieceName(row)}.`
    : describeBest(row, rows.filter((other) => other !== row));
  const rate = averageRate(row);
  const facts = [
    ['Distance', distanceMeters === null ? null : formatMeters(distanceMeters)],
    ['Split', distanceMeters === null ? null : formatSplit(row)],
    ['Stroke rate', rate === null ? null : `${rate} per minute`],
    ['Strokes', strokes === null ? null : strokes.toLocaleString('en-US')],
    ['Resistance', levelText(row) || null],
    ['Paused', pausedSec > 0 ? formatTenths(pausedSec) : null],
  ].filter(([, value]) => value !== null);

  const problem = make('div');
  const deleteArea = make('div');
  function offerDelete() {
    deleteArea.replaceChildren(button('Delete row', () => {
      deleteArea.replaceChildren(make('div', { class: 'problem', role: 'group', 'aria-label': 'Delete row' },
        make('p', {}, "Delete this row? Your bests are worked out without it, and you can't undo this."),
        button('Yes, delete it', () => trySave(store, problem, async () => {
          await store.deleteRow(row.id);
          goBack('row');
        }), 'button danger'),
        button('No, keep it', offerDelete, 'button secondary')));
    }, 'button danger'));
  }
  offerDelete();

  return {
    content: make('div', {},
      backButton('Back', 'row'),
      title(`Row, ${pieceName(row)}`),
      make('p', { class: 'muted' }, showTime(startedAt, timeZone)),
      make('p', { class: 'result-time' }, formatRowTime(row)),
      verdict ? make('p', { class: isBest ? 'note' : 'muted' }, verdict) : null,
      facts.length > 0 ? make('section', {},
        make('dl', {}, facts.map(([name, value]) => make('div', {}, make('dt', {}, name), make('dd', {}, value))))) : null,
      note ? make('section', {}, make('p', { class: 'session-note' }, note)) : null,
      deleteArea,
      problem),
  };
};
