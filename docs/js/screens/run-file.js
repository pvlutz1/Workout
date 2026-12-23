// Reads a chosen GPX file, and says why when that fails.
import { looksLikeGpx, parseGpx, readSummary, RunFileError } from '../core/gpx.js';
import { measureRun, withSummary } from '../core/run.js';

const START_OF_FILE_BYTES = 65536;

const PROBLEMS = {
  'not-gpx': (name) => `${name} isn't a GPX file. Export the run as GPX and try again.`,
  damaged: (name) => `${name} is damaged and can't be read. Export it again.`,
  'no-times': (name) => `${name} has a route but no times, so it may be a planned route, not a run.`,
  'too-little': (name) => `${name} has too little GPS data. You can add this run by hand.`,
  unreadable: (name) => `${name} couldn't be opened. If it is in iCloud Drive, open it once in the Files app, then try again.`,
};

export const fileProblem = (error, name) =>
  PROBLEMS[error instanceof RunFileError ? error.code : 'unreadable'](name);

export async function readRunFile(file) {
  // Check the start first, so choosing a long video doesn't fill the memory.
  const start = await file.slice(0, START_OF_FILE_BYTES).text();
  if (!looksLikeGpx(start)) throw new RunFileError('not-gpx');
  const xml = await file.text();
  return { run: withSummary(measureRun(parseGpx(xml)), readSummary(xml)), xml };
}
