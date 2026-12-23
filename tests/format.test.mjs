import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatClock, formatMiles, formatPace } from '../docs/js/core/format.js';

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
