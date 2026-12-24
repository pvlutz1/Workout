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
  assert.equal(await pngSize('icons/kettlebell-180.png'), '180x180');
});

test('text and its background differ enough to read, and colors live in one place', async () => {
  const css = (await read('css/app.css')).toString();
  const [, variables, rest] = /:root \{(.*?)\n\}(.*)/s.exec(css);
  assert.doesNotMatch(rest, /#[0-9a-f]{3,8}\b/i, 'colors belong in :root');
  const colors = Object.fromEntries([...variables.matchAll(/--([\w-]+): #(\w{6});/g)].map((match) => match.slice(1)));
  const light = (name) => {
    const [red, green, blue] = colors[name].match(/../g)
      .map((part) => parseInt(part, 16) / 255)
      .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const contrast = (one, other) => {
    const [dark, bright] = [light(one), light(other)].sort((a, b) => a - b);
    return (bright + 0.05) / (dark + 0.05);
  };
  const pairs = [
    ...['text', 'muted', 'link', 'notice', 'danger', 'beginner', 'intermediate', 'expert']
      .flatMap((text) => ['background', 'background-low', 'surface'].map((behind) => [text, behind])),
    ['text', 'fill'], ['link', 'fill'], ['danger', 'fill'], ['on-accent', 'accent'],
    ['on-navy', 'navy'], ['on-navy', 'navy-button'], ['on-blue', 'navy'], ['on-blue', 'blue'], ['number', 'surface'],
    ...['work', 'rest', 'break'].flatMap((phase) => [[`on-${phase}`, phase], [`on-${phase}`, `${phase}-button`]]),
  ];
  for (const [text, behind] of pairs) {
    assert.ok(contrast(text, behind) >= 4.5, `${text} on ${behind}: ${contrast(text, behind).toFixed(1)}`);
  }
  for (const drawn of ['edge', 'workouts', 'rowing', 'running']) {
    assert.ok(contrast(drawn, 'surface') >= 3, `${drawn} must be visible on a card`);
  }
});

test('the version has three numbers', () => {
  assert.match(VERSION, /^\d+\.\d+\.\d+$/);
});
