import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { VERSION } from '../docs/js/version.js';

const SITE = new URL('../docs/', import.meta.url);
const read = (path) => readFile(new URL(path, SITE));

async function pngSize(path) {
  const bytes = await read(path);
  assert.equal(bytes.toString('latin1', 1, 4), 'PNG', `${path} is not a PNG`);
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

test('every link in the page is relative and points to a real file', async () => {
  const html = (await read('index.html')).toString();
  const links = [...html.matchAll(/(?:href|src)="([^"#][^"]*)"/g)].map((match) => match[1]);
  assert.ok(links.length > 0);
  for (const link of links) {
    assert.doesNotMatch(link, /^(\/|[a-z]+:)/i, `${link} must be relative`);
    await read(link);
  }
});

test('the manifest opens as its own app from the subfolder, with real icons', async () => {
  const manifest = JSON.parse(await read('app.webmanifest'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  for (const icon of manifest.icons) {
    assert.equal(await pngSize(icon.src), icon.sizes);
  }
});

test('the iPhone icon is 180 pixels square', async () => {
  assert.equal(await pngSize('icons/apple-touch-icon.png'), '180x180');
});

test('the version has three numbers', () => {
  assert.match(VERSION, /^\d+\.\d+\.\d+$/);
});
