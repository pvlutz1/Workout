import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { looksLikeGpx, parseGpx } from '../docs/js/core/gpx.js';
import { gpx, point, steady } from './helpers.mjs';

const fixture = (name) => readFile(new URL(`gpx/${name}`, import.meta.url), 'utf8');
const refusedAs = (code) => (error) => error.code === code;

test('reads position, time and elevation of each track point', () => {
  const [[first]] = parseGpx(gpx([
    { lat: 10.5, lon: -20.25, time: '2026-01-02T10:00:00.500Z', ele: 31.5 },
  ]));
  assert.deepEqual(first, { lat: 10.5, lon: -20.25, time: 1767348000500, ele: 31.5 });
});

test('reads prefixed names, comments, CDATA, extensions and single quotes', async () => {
  const segments = parseGpx(await fixture('prefixed.gpx'));
  assert.deepEqual(segments, [
    [
      { lat: 10, lon: 20, time: 1767348000000, ele: 5 },
      { lat: 10.001, lon: 20, time: 1767348060000, ele: null },
    ],
    [{ lat: 10.002, lon: 20, time: 1767348120000, ele: null }],
  ]);
});

test('a time without a zone is UTC, as the GPX format says', () => {
  const [[first]] = parseGpx(gpx([point(0, 0, { time: '2026-01-02T10:00:00' })]));
  assert.equal(first.time, 1767348000000);
});

test('a time with an offset is converted', () => {
  const [[first]] = parseGpx(gpx([point(0, 0, { time: '2026-01-02T05:00:00-05:00' })]));
  assert.equal(first.time, 1767348000000);
});

test('missing or unreadable values become null instead of zero', () => {
  const [[first]] = parseGpx(gpx([{ lat: '', lon: 'abc', time: 'yesterday' }, point(5, 15)]));
  assert.deepEqual(first, { lat: null, lon: null, time: null, ele: null });
});

test('refuses files that are not GPX', () => {
  for (const text of ['', 'hello', '\uFFFD\uFFFDJFIF\0\0<x', '<html><body></body></html>', '{"a":1}']) {
    assert.throws(() => parseGpx(text), refusedAs('not-gpx'), JSON.stringify(text));
  }
});

test('refuses a GPX file that is cut short', () => {
  const whole = gpx(steady(0, 100));
  assert.throws(() => parseGpx(whole.slice(0, whole.length / 2)), refusedAs('damaged'));
  assert.throws(() => parseGpx(whole.replace('</gpx>', '')), refusedAs('damaged'));
});

test('refuses a GPX file whose tags do not match', () => {
  assert.throws(() => parseGpx(gpx([point(0, 0)]).replace('</trkseg>', '')), refusedAs('damaged'));
});

test('a planned route is refused because it has no times', async () => {
  assert.throws(() => parseGpx('<gpx><rte><rtept lat="1" lon="2"/><rtept lat="1.1" lon="2"/></rte></gpx>'), refusedAs('no-times'));
  assert.throws(() => parseGpx(gpx([point(0, 0, { time: null }), point(5, 15, { time: null })])), refusedAs('no-times'));
});

test('spots GPX from the start of a file, so a large video is never read whole', () => {
  assert.equal(looksLikeGpx('\uFEFF<?xml version="1.0"?>\n<!-- made up -->\n<gpx version="1.1">'), true);
  assert.equal(looksLikeGpx('<g:gpx xmlns:g="x">'), true);
  assert.equal(looksLikeGpx('\uFFFD\uFFFDJFIF'), false);
  assert.equal(looksLikeGpx('<gpxish>'), false);
});
