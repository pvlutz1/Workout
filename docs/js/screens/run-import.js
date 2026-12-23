// Importing runs: one line for each chosen file. A file that can't be used
// never stops the others.
import { formatClock, formatMiles } from '../core/format.js';
import { button, make } from '../dom.js';
import { go } from '../router.js';
import { backButton, title, trySave } from './parts.js';
import { fileProblem, readRunFile } from './run-file.js';
import { showDay } from './sessions.js';

// Files chosen on another screen, on their way to the import screen.
let chosen = [];

// Opens the iPhone's file picker. It isn't limited to GPX, because iOS may then
// gray out the very files that are needed.
function filePicker(text, onfiles, className = 'button') {
  const input = make('input', {
    id: 'run-files', class: 'visually-hidden', type: 'file', multiple: true,
    onchange: () => {
      const files = [...input.files];
      input.value = ''; // lets the same file be chosen again
      if (files.length > 0) onfiles(files);
    },
  });
  return [make('label', { class: className, for: input.id }, text), input];
}

export const importButton = (className) => filePicker('Import runs', (files) => {
  chosen = files;
  go('runs/import');
}, className);

const describeRun = (run) => `${formatMiles(run.distanceMeters)} on ${showDay(run.startedAt, run.timeZone)}`;

// Going back from a run shows the same results again, with their questions.
export function runImportScreen(store) {
  let content = null;
  return async () => {
    if (chosen.length > 0 || !content) content = importPage(store);
    return { keepScroll: true, content };
  };
}

function importPage(store) {
  const lines = make('ul', { class: 'rows' });
  const summary = make('p', { role: 'status' });
  const problem = make('div');
  const counts = { imported: 0, duplicate: 0, failed: 0 };

  function showSummary(isBusy) {
    const { imported, duplicate, failed } = counts;
    summary.textContent = isBusy ? 'Reading the files…' : [
      `${imported} imported`,
      duplicate > 0 ? `${duplicate} already here` : '',
      failed > 0 ? `${failed} not usable` : '',
    ].filter(Boolean).join(', ');
  }

  // Both runs are kept until the owner says that they are the same one.
  function askAboutByHand(run, byHand) {
    const failed = make('div');
    const area = make('div', { class: 'panel', role: 'group', 'aria-label': 'Is this the same run?' },
      make('p', {}, `You also typed in a run of ${formatMiles(byHand.distanceMeters)} in ${formatClock(byHand.runSec)} that day. Is it the same run?`),
      button('Yes, keep the imported one', () => trySave(store, failed, async () => {
        await store.replaceByHand(byHand.id, run.id);
        area.replaceChildren(make('p', { role: 'status' }, 'The one you typed in is removed.'));
      }), 'button secondary'),
      button('No, keep both', () => area.replaceChildren(make('p', { role: 'status' }, 'Both are kept.')), 'button secondary'),
      failed);
    return area;
  }

  function showResult(line, name, { duplicate, run, byHand }) {
    if (duplicate) {
      counts.duplicate += 1;
      line.replaceChildren(
        make('a', { href: `#runs/${encodeURIComponent(duplicate.id)}` },
          make('span', { class: 'row-name' }, `Already imported: ${describeRun(duplicate)}`),
          make('span', { class: 'row-detail' }, name)));
      return;
    }
    counts.imported += 1;
    const { droppedPoints } = run;
    line.replaceChildren(...[
      make('a', { href: `#runs/${encodeURIComponent(run.id)}` },
        make('span', { class: 'row-name' }, `Imported: ${describeRun(run)}`),
        make('span', { class: 'row-detail' }, `${formatClock(run.runSec)} · ${name}`),
        droppedPoints > 0 ? make('span', { class: 'row-extra muted' },
          `Ignored ${droppedPoints.toLocaleString('en-US')} bad GPS point${droppedPoints === 1 ? '' : 's'}`) : null),
      byHand ? askAboutByHand(run, byHand) : null,
    ].filter(Boolean));
  }

  // Fails only when the run can't be saved. A file that can't be used is a result.
  async function importOne({ file, line }) {
    let measured;
    try {
      measured = (await readRunFile(file)).run;
    } catch (error) {
      counts.failed += 1;
      line.replaceChildren(make('span', { class: 'failed' }, fileProblem(error, file.name)));
      return;
    }
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    showResult(line, file.name, await store.addImportedRun(measured, timeZone));
  }

  async function importFiles(files) {
    const waiting = files.map((file) => {
      const line = make('li', { class: 'import-line' }, make('span', { class: 'row-name' }, file.name), make('span', { class: 'row-detail' }, 'Waiting'));
      lines.append(line);
      return { file, line };
    });
    // Goes on from the file that couldn't be saved when tapping Try again.
    await trySave(store, problem, async () => {
      showSummary(true);
      try {
        while (waiting.length > 0) {
          await importOne(waiting[0]);
          waiting.shift();
        }
      } finally {
        showSummary(false);
      }
    });
  }

  let work = Promise.resolve();
  const add = (files) => {
    help.hidden = true;
    results.hidden = false;
    work = work.then(() => importFiles(files));
  };

  const results = make('section', { hidden: true }, make('h2', {}, 'Results'), summary, lines, problem);
  const help = make('section', {},
    make('h2', {}, 'Get the files first'),
    make('ol', { class: 'steps' },
      make('li', {}, 'On your iPhone, open WorkoutGPX and choose one or more runs.'),
      make('li', {}, 'Export them as GPX and save them to the Files app.'),
      make('li', {}, 'Come back here, tap Choose files and pick them.')));

  const files = chosen;
  chosen = [];
  if (files.length > 0) add(files);

  return make('div', {},
    backButton('Back', 'runs'),
    title('Import runs'),
    make('p', { class: 'muted' }, 'You can pick several at once. Runs that are here already are skipped.'),
    results,
    filePicker('Choose files', add),
    help,
    make('a', { class: 'button secondary', href: '#runs' }, 'See all runs'));
}
