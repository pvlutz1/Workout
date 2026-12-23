import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseGpx } from '../docs/js/core/gpx.js';
import { measureRun } from '../docs/js/core/run.js';
import { gpx, point, START, steady } from './helpers.mjs';

const measure = (...segments) => measureRun(parseGpx(gpx(...segments)));
const near = (actual, expected, tolerance = 0.5) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

test('a steady run: 600 seconds at 3 m/s is 1,800 m', () => {
  const run = measure(steady(0, 600));
  near(run.distanceMeters, 1800);
  assert.equal(run.elapsedSec, 600);
  assert.equal(run.runSec, 600);
  assert.equal(run.droppedPoints, 0);
  assert.equal(run.startedAt, new Date(START).toISOString());
});

test('east-west distance shrinks away from the equator', () => {
  // At 60 degrees north a degree of longitude is half as long: 0.001 is 55.6 m.
  const run = measure([point(0, 0, { lat: 60, lon: 20 }), point(20, 0, { lat: 60, lon: 20.001 })]);
  near(run.distanceMeters, 55.6, 0.1);
});

test('a segment break is a pause: its time and distance do not count', () => {
  const run = measure(steady(0, 100), steady(160, 260, 1000));
  near(run.distanceMeters, 600);
  assert.equal(run.elapsedSec, 260);
  assert.equal(run.runSec, 200);
  assert.equal(run.pauses, 1);
});

test('a long gap without movement inside a segment is a pause', () => {
  const run = measure([...steady(0, 100), ...steady(160, 260, 310)]);
  assert.equal(run.runSec, 200);
  assert.equal(run.pauses, 1);
});

test('a long gap with movement, such as a tunnel, is not a pause', () => {
  const run = measure([...steady(0, 100), ...steady(160, 260, 480)]);
  assert.equal(run.runSec, 260);
  near(run.distanceMeters, 780);
});

test('standing still with points still arriving is not a pause', () => {
  const run = measure([...steady(0, 100), point(105, 300), point(110, 300), ...steady(115, 215, 300)]);
  assert.equal(run.runSec, 215);
});

test('drops and counts each kind of bad point without changing the distance', () => {
  const run = measure([
    ...steady(0, 100),
    point(101, 303, { lat: '' }),
    point(102, 306, { lat: 91 }),
    point(103, 309, { lon: -181 }),
    point(103, 309, { time: null }),
    point(100, 300),
    point(50, 150),
    point(104, 5000),
    ...steady(105, 200, 315),
  ]);
  assert.equal(run.droppedPoints, 7);
  assert.deepEqual(run.droppedBecause, { incomplete: 4, outOfOrder: 2, jump: 1 });
  near(run.distanceMeters, 600);
});

test('a first point far from the rest is the bad one', () => {
  const run = measure([point(0, 50000), ...steady(5, 605)]);
  assert.equal(run.droppedPoints, 1);
  assert.deepEqual(run.droppedBecause, { incomplete: 0, outOfOrder: 0, jump: 1 });
  near(run.distanceMeters, 1800);
  assert.equal(run.elapsedSec, 600);
});

test('a segment left with no good points does not add a pause', () => {
  const run = measure(steady(0, 100), [point(101, 0, { time: null })], steady(160, 260, 300));
  assert.equal(run.pauses, 1);
  assert.equal(run.runSec, 200);
});

test('refuses a file with under 2 good points or under 50 m', () => {
  const tooLittle = (error) => error.code === 'too-little';
  assert.throws(() => measure([point(0, 0)]), tooLittle);
  assert.throws(() => measure([point(0, 0), point(20, 49)]), tooLittle);
  assert.throws(() => measureRun(parseGpx('<gpx></gpx>')), tooLittle);
  near(measure([point(0, 0), point(20, 51)]).distanceMeters, 51);
});
