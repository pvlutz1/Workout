import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatPace } from '../docs/js/core/format.js';
import { parseGpx, readSummary } from '../docs/js/core/gpx.js';
import { drawRoute, fastestSecs, makeRoute } from '../docs/js/core/route.js';
import { measureRun, withSummary } from '../docs/js/core/run.js';
import { dayOf, mondayOf } from '../docs/js/core/days.js';
import {
  bestRun, correctRun, createImportedRun, createManualRun, findDuplicate, findSameByHand, milesToMeters,
  runProblem, weeksOf, weekWith,
} from '../docs/js/core/runs.js';
import { fastMileRun, gpx, point, steady } from './helpers.mjs';

const NOW = '2027-01-05T10:00:00.000Z';
const MILE = 1609.344;
const near = (actual, expected, tolerance = 0.5) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);
const importRun = (xml, id = 'a', timeZone = 'UTC') =>
  createImportedRun(withSummary(measureRun(parseGpx(xml)), readSummary(xml)), timeZone, id, NOW);
const withTotals = (xml, text) => xml.replace('<name>Made up</name>', `<name>Made up</name><desc>${text}</desc>`);
const byHand = (fields = {}) => createManualRun({
  startedAt: '2027-01-04T17:00:00.000Z', timeZone: 'America/New_York', distanceMeters: 5000, runSec: 1500, note: '', ...fields,
}, fields.id ?? 'm', NOW);
const routeOf = (...segments) => makeRoute(measureRun(parseGpx(gpx(...segments))).segments);

test('finds the fast mile in the middle of a slower run', () => {
  const { run } = importRun(fastMileRun());
  near(run.bests.mile, 420, 1);
  assert.equal(run.bests['5k'], null);
});

test('a steady run gives exact times between points', () => {
  const route = routeOf(steady(0, 4000));
  const secs = fastestSecs(route, [MILE, 5000, 10_000, 12_000], 12_000);
  [MILE / 3, 5000 / 3, 10_000 / 3, 4000].forEach((expected, index) => near(secs[index], expected, 0.1));
  assert.deepEqual(fastestSecs(route, [12_001], 12_000), [null]);
});

test('the fastest stretch can start or end between two points', () => {
  // 100 m at 1 m/s, 100 m at 5 m/s, 100 m at 1 m/s, with few points.
  const route = routeOf([point(0, 0), point(100, 100), point(120, 200), point(220, 300)]);
  const [sec] = fastestSecs(route, [150], 300);
  near(sec, 70, 0.1);
});

test('a pause counts as time, so it can not make a record', () => {
  const total = 1800;
  const [sec] = fastestSecs(routeOf(steady(0, 300), steady(400, 700, 900)), [1000], total);
  near(sec, 1000 / 3 + 100, 0.2);
  const [short] = fastestSecs(routeOf(steady(0, 300), steady(400, 700, 900)), [800], total);
  near(short, 800 / 3, 0.2);
});

test("bests inside a run are stretched to Apple's distance", () => {
  // The GPS says 1,800 m and Apple 1.17 mi (1,883 m), so a mile takes less time.
  const { run } = importRun(withTotals(gpx(steady(0, 600)), 'Distance 1.17 mi, Duration 9m 58s'));
  near(run.distanceMeters, 1.17 * MILE, 0.01);
  assert.equal(run.runSec, 598);
  near(run.gps.distanceMeters, 1800);
  near(run.bests.mile, 600 / 1.17, 0.5);
});

test("10K counts when Apple's rounded total is 6.21 mi", () => {
  const { run } = importRun(withTotals(gpx(steady(0, 3340)), 'Distance 6.21 mi, Duration 55m 40s'));
  near(run.bests['10k'], 3340);
  assert.equal(importRun(withTotals(gpx(steady(0, 3340)), 'Distance 6.20 mi, Duration 55m 40s')).run.bests['10k'], null);
});

test('correcting a run scales its bests, keeps the first numbers and can be undone', () => {
  const { run, route } = importRun(gpx(steady(0, 1200)));
  const first = { distanceMeters: run.distanceMeters, runSec: 1200 };
  const once = correctRun(run, route.segments, { distanceMeters: run.distanceMeters, runSec: 1320 }, NOW);
  near(once.bests.mile, run.bests.mile * 1.1);
  const twice = correctRun(once, route.segments, { distanceMeters: 4000, runSec: 1200 }, NOW);
  assert.deepEqual(twice.original, first);
  near(twice.bests.mile, 1200 * MILE / 4000);
  assert.deepEqual(correctRun(twice, route.segments, first, NOW), run);
});

test('a hand-entered 5K in 25:00 is 8:03 per mile and a 5K result', () => {
  const run = byHand();
  assert.equal(formatPace(run.runSec, run.distanceMeters), '8:03 /mi');
  assert.deepEqual(run.bests, { mile: null, '5k': 1500, '10k': null });
});

test('a hand-entered run counts from 0.5% under to 2% over', () => {
  const counts = (distanceMeters) => byHand({ distanceMeters }).bests['5k'] !== null;
  assert.deepEqual([4974, 4976, 5099, 5101].map(counts), [false, true, true, false]);
});

test('records follow deleting and correcting, and the first of two equals keeps it', () => {
  const slow = byHand({ id: 'slow', runSec: 1600 });
  const fast = byHand({ id: 'fast', startedAt: '2027-01-05T17:00:00.000Z' });
  const equal = byHand({ id: 'equal', startedAt: '2027-01-06T17:00:00.000Z' });
  assert.equal(bestRun([equal, slow, fast], '5k').id, 'fast');
  assert.equal(bestRun([slow], '5k').id, 'slow');
  assert.equal(bestRun([slow, correctRun(fast, null, { distanceMeters: 5000, runSec: 1700 }, NOW)], '5k').id, 'slow');
  assert.equal(bestRun([slow], '10k'), null);
});

test('recognizes a file imported before, also after a correction', () => {
  const { run, route } = importRun(gpx(steady(0, 600)), 'a');
  const again = importRun(gpx(steady(0, 600)), 'b').run;
  const corrected = correctRun(run, route.segments, { distanceMeters: 2500, runSec: 600 }, NOW);
  assert.equal(findDuplicate(again, [run]), run);
  assert.equal(findDuplicate(again, [corrected]), corrected);
  const later = (seconds) => ({ ...again, startedAt: new Date(Date.parse(run.startedAt) + seconds * 1000).toISOString() });
  assert.equal(findDuplicate(later(5), [run]), run);
  assert.equal(findDuplicate(later(6), [run]), null);
  assert.equal(findDuplicate({ ...again, distanceMeters: run.distanceMeters * 1.06 }, [run]), null);
});

test('finds a hand-entered run of the same day and nearly the same distance', () => {
  const typed = byHand();
  // 03:00 UTC on January 5 is still January 4 in New York.
  const imported = { ...typed, source: 'gpx', startedAt: '2027-01-05T03:00:00.000Z', distanceMeters: 5200 };
  assert.equal(findSameByHand(imported, [typed]), typed);
  assert.equal(findSameByHand({ ...imported, timeZone: 'UTC' }, [typed]), null);
  assert.equal(findSameByHand({ ...imported, distanceMeters: 5300 }, [typed]), null);
});

test('weeks run Monday to Sunday by the date where the run was', () => {
  assert.deepEqual(['2027-01-03', '2027-01-04', '2027-01-10', '2027-01-11'].map(mondayOf),
    ['2026-12-28', '2027-01-04', '2027-01-04', '2027-01-11']);
  const sundayEvening = byHand({ startedAt: '2027-01-04T02:00:00.000Z', distanceMeters: 1000 });
  assert.equal(dayOf(sundayEvening), '2027-01-03');
  assert.equal(dayOf({ ...sundayEvening, timeZone: 'Not/Real' }).length, 10);
  const monday = byHand({ distanceMeters: 2000 });
  const sunday = byHand({ startedAt: '2027-01-10T17:00:00.000Z', distanceMeters: 3000 });
  assert.deepEqual(weeksOf([sundayEvening, sunday, monday]).map(({ monday: start, meters, runs }) => [start, meters, runs.length]),
    [['2027-01-04', 5000, 2], ['2026-12-28', 1000, 1]]);
  assert.equal(weekWith([monday, sunday], '2027-01-06T12:00:00.000Z', 'UTC').meters, 5000);
  assert.equal(weekWith([monday], '2027-01-20T12:00:00.000Z', 'UTC').meters, 0);
});

test('typed numbers are checked, and 3.11 miles is 5K', () => {
  assert.deepEqual([1, 3.11, 6.21].map(milesToMeters), [MILE, 5000, 10_000]);
  assert.equal(milesToMeters(2), 2 * MILE);
  assert.equal(runProblem({ distanceMeters: 5000, runSec: 1500 }), null);
  assert.match(runProblem({ distanceMeters: null, runSec: 1500 }), /distance/);
  assert.match(runProblem({ distanceMeters: 5000, runSec: 0 }), /more than zero/);
  assert.match(runProblem({ distanceMeters: 5000, runSec: 150 }), /that fast/);
});

test('the drawing keeps the shape, with north up', () => {
  // 100 m east, then 50 m north, at 60 degrees north where longitude is half as wide.
  const degrees = 1 / 111194.9266;
  const route = [[[0, 60, 20, null], [50, 60, 20 + 200 * degrees, null]], [[80, 60 + 50 * degrees, 20 + 200 * degrees, null]]];
  const { width, height, lines, start, end } = drawRoute(route, 120, 10);
  near(width, 120, 0.2);
  near(height, 70, 0.2);
  assert.equal(lines.length, 2);
  near(start[1], 60, 0.2);
  assert.deepEqual(end, [110, 10]);
});
