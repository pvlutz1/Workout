import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listContents } from '../docs/js/core/gpx-contents.js';

const FILE = `<gpx version="1.1" creator="Made up"><metadata><bounds minlat="10.1" maxlon="20.2"/>
<x:totalDistance unit="mi">0.02</x:totalDistance></metadata>
<trk><name>Test</name><trkseg>
<trkpt lat="10.1" lon="20.1"><time>2026-01-02T10:00:00Z</time><extensions><x:speed>9</x:speed></extensions></trkpt>
<trkpt lat="10.2" lon="20.2"><time>2026-01-02T10:00:02Z</time><extensions><x:speed>3</x:speed><x:lat>10.2</x:lat></extensions></trkpt>
<trkpt lat="10.3" lon="20.3"><time>2026-01-02T10:00:06Z</time><extensions><x:speed>2</x:speed></extensions></trkpt>
</trkseg></trk></gpx>`;

const find = (name) => listContents(FILE).fields.find((field) => field.name === name);

test('lists values outside the points, where a total distance would be', () => {
  assert.deepEqual(find('metadata > totalDistance'), { name: 'metadata > totalDistance', count: 1, first: '0.02', last: '0.02' });
  assert.equal(find('metadata > totalDistance unit').first, 'mi');
  assert.equal(find('gpx creator').first, 'Made up');
});

test('groups a value that every point has, with its first and last', () => {
  assert.deepEqual(find('trkpt > extensions > speed'), { name: 'trkpt > extensions > speed', count: 3, first: '9', last: '2' });
});

test('never gives away a position', () => {
  assert.doesNotMatch(JSON.stringify(listContents(FILE).fields), /[12]0\.[123]/);
  assert.equal(find('trkpt lat').first, 'hidden');
  assert.equal(find('trkpt > extensions > lat').first, 'hidden');
});

test('adds up distance from recorded speeds: 3 m/s for 2 s and 2 m/s for 4 s is 14 m', () => {
  assert.equal(listContents(FILE).speedMeters, 14);
});

test('has no speed distance when the file has no speeds', () => {
  assert.equal(listContents(FILE.replaceAll('x:speed', 'x:other')).speedMeters, null);
});
