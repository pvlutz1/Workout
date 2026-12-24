import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeBeepTrack } from '../docs/js/core/beep-track.js';

const bytes = makeBeepTrack({ totalSec: 3, beeps: [{ atSec: 1, hertz: 1000, seconds: 0.5 }], loudness: 0.8 });
const samples = new Int16Array(bytes, 44);
const loudest = (fromSec, toSec) => Math.max(...samples.subarray(fromSec * 8000, toSec * 8000).map(Math.abs)) / 32767;

test('the track is a sound file of the asked length', () => {
  assert.equal(String.fromCharCode(...new Uint8Array(bytes, 0, 4)), 'RIFF');
  assert.equal(new DataView(bytes).getUint32(40, true), samples.byteLength);
  assert.equal(samples.length, 3 * 8000);
});

test('it beeps only at the set time, and is never quite silent', () => {
  assert.ok(Math.abs(loudest(1, 1.5) - 0.8) < 0.01);
  for (const [from, to] of [[0, 1], [1.5, 3]]) {
    assert.ok(loudest(from, to) > 0);
    assert.ok(loudest(from, to) < 0.001);
  }
});
