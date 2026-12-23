import { formatClock, formatMiles, formatPace } from '../core/format.js';
import { listContents } from '../core/gpx-contents.js';
import { fileProblem, readRunFile } from './run-file.js';

const MAX_VALUE_LENGTH = 80;
const shorten = (text) => (text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH)}…` : text);
const element = (id) => document.getElementById(id);

function showRun(run) {
  const started = new Date(run.startedAt);
  element('run-date').textContent = started.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
  element('run-distance').textContent = formatMiles(run.distanceMeters);
  element('run-time').textContent = formatClock(run.runSec);
  element('run-pace').textContent = formatPace(run.runSec, run.distanceMeters);
  element('run-source').textContent = run.distanceFrom === 'file' ? "Apple's, from the file" : 'GPS points';
  element('run-gps').textContent = `${formatMiles(run.gps.distanceMeters)} in ${formatClock(run.gps.runSec)}`;
  element('run-elapsed').textContent = formatClock(run.elapsedSec);
  element('run-pauses').textContent = run.pauses;
  element('run-points').textContent = run.goodPoints.toLocaleString('en-US');
  element('run-dropped').textContent = run.droppedPoints.toLocaleString('en-US');
}

function showContents({ droppedBecause }, { fields, speedMeters }) {
  const { incomplete, outOfOrder, jump } = droppedBecause;
  const rows = [
    ['Distance from recorded speeds', speedMeters === null ? 'No speeds in the file' : formatMiles(speedMeters)],
    ['Why points were ignored', `${jump} jumped, ${outOfOrder} out of order, ${incomplete} incomplete`],
    ...fields.map(({ name, count, first, last }) => [
      name,
      count === 1 ? shorten(first) : `${count.toLocaleString('en-US')} times, from ${shorten(first)} to ${shorten(last)}`,
    ]),
  ];
  element('run-contents').replaceChildren(...rows.map(([name, value]) => {
    const row = document.createElement('div');
    const label = document.createElement('dt');
    const detail = document.createElement('dd');
    label.textContent = name;
    detail.textContent = value;
    row.append(label, detail);
    return row;
  }));
}

export function setUpRunTest() {
  const input = element('run-file');
  const message = element('run-message');
  const result = element('run-result');
  let latest = null;

  input.addEventListener('change', async () => {
    const [file] = input.files;
    if (!file) return;
    latest = file;
    result.hidden = true;
    message.textContent = `Reading ${file.name}…`;
    try {
      const { run, xml } = await readRunFile(file);
      if (latest !== file) return;
      showRun(run);
      showContents(run, listContents(xml));
      result.hidden = false;
      message.textContent = file.name;
    } catch (error) {
      if (latest !== file) return;
      message.textContent = fileProblem(error, file.name);
    } finally {
      // Lets the same file be chosen again.
      if (latest === file) input.value = '';
    }
  });
}
