import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatClock, formatMeters, formatMiles, formatPace, formatTenths, parseNumber } from '../docs/js/core/format.js';

test('durations round to whole seconds and show hours only when needed', () => {
  assert.equal(formatClock(0), '0:00');
  assert.equal(formatClock(65.4), '1:05');
  assert.equal(formatClock(59.6), '1:00');
  assert.equal(formatClock(3599.7), '1:00:00');
  assert.equal(formatClock(3725), '1:02:05');
});

test('meters show as miles with two decimals', () => {
  assert.equal(formatMiles(1609.344), '1.00 mi');
  assert.equal(formatMiles(5000), '3.11 mi');
});

test('5K in 25:00 is 8:03 per mile', () => {
  assert.equal(formatPace(1500, 5000), '8:03 /mi');
});

test('rowing times keep their tenths', () => {
  assert.equal(formatTenths(120), '2:00.0');
  assert.equal(formatTenths(112.44), '1:52.4');
  assert.equal(formatTenths(59.96), '1:00.0');
  assert.equal(formatTenths(3725.5), '1:02:05.5');
});

test('meters show with a comma for thousands', () => {
  assert.equal(formatMeters(2000), '2,000 m');
  assert.equal(formatMeters(498.6), '499 m');
});

test('typed numbers may have a comma for thousands or for decimals', () => {
  assert.equal(parseNumber('2,000'), 2000);
  assert.equal(parseNumber('12,000.5'), 12000.5);
  assert.equal(parseNumber(' 0,5 '), 0.5);
  assert.equal(parseNumber('0,500'), 0.5);
  assert.equal(parseNumber('0.31'), 0.31);
  for (const text of ['', ' ', 'ten', '1.2.3']) assert.ok(Number.isNaN(parseNumber(text)), text);
});
