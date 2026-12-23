import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseGpx, readSummary } from '../docs/js/core/gpx.js';
import { measureRun, withSummary } from '../docs/js/core/run.js';
import { gpx, steady } from './helpers.mjs';

const withDescription = (text) => gpx(steady(0, 600)).replace('<name>Made up</name>', `<name>Made up</name><desc>${text}</desc>`);
const read = (text) => readSummary(withDescription(text));

test("reads Apple's distance and time from a WorkoutGPX description", () => {
  assert.deepEqual(read('Distance 1.47 mi, Duration 19m 38s, Energy 148 kcal, Elevation gain 66 ft'), { distanceMeters: 1.47 * 1609.344, runSec: 1178 });
});

test('reads kilometers, hours and short times', () => {
  assert.deepEqual(read('Distance 10.5 km, Duration 1h 2m 3s'), { distanceMeters: 10500, runSec: 3723 });
  assert.equal(read('Duration 45s').runSec, 45);
  assert.equal(read('Duration 1h 5m').runSec, 3900);
});

test('a missing or different description gives nothing', () => {
  assert.deepEqual(readSummary(gpx(steady(0, 600))), { distanceMeters: null, runSec: null });
  assert.deepEqual(read('A distance run by the river, Duration unknown'), { distanceMeters: null, runSec: null });
});

test('a description inside a track point is not the summary', () => {
  const xml = gpx(steady(0, 600)).replace('<time>', '<desc>Distance 9 mi</desc><time>');
  assert.equal(readSummary(xml).distanceMeters, null);
});

// The steady run is 1,800 m in 600 s.
const run = () => measureRun(parseGpx(gpx(steady(0, 600))));

test("Apple's numbers are used and the GPS ones are kept", () => {
  const result = withSummary(run(), { distanceMeters: 1750, runSec: 595 });
  assert.equal(result.distanceMeters, 1750);
  assert.equal(result.runSec, 595);
  assert.equal(Math.round(result.gps.distanceMeters), 1800);
  assert.equal(result.gps.runSec, 600);
  assert.equal(result.distanceFrom, 'file');
});

test('without a summary the GPS numbers stand', () => {
  const result = withSummary(run(), { distanceMeters: null, runSec: null });
  assert.equal(Math.round(result.distanceMeters), 1800);
  assert.equal(result.runSec, 600);
  assert.equal(result.distanceFrom, 'gps');
});

test('a summary that cannot belong to this route is ignored', () => {
  const far = withSummary(run(), { distanceMeters: 2300, runSec: 900 });
  assert.equal(far.distanceFrom, 'gps');
  assert.equal(far.runSec, 600);
  assert.equal(withSummary(run(), { distanceMeters: 1400, runSec: 0 }).distanceFrom, 'gps');
});
