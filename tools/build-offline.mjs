// Writes the version, every file of the site and their checksums into
// docs/sw.js. Run it after any change in docs/. A test fails when it is missing.
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOCS = fileURLToPath(new URL('../docs', import.meta.url));
const NOT_STORED = ['sw.js', '.nojekyll'];

export async function buildServiceWorker(docs = DOCS) {
  const entries = await readdir(docs, { recursive: true, withFileTypes: true });
  const paths = entries.filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(docs.length + 1).split(sep).join('/'))
    .filter((path) => !NOT_STORED.includes(path))
    .sort();
  const hash = (content, encoding) => createHash('sha256').update(content).digest(encoding);
  const lines = await Promise.all(paths.map(async (path) =>
    `  '${path}': 'sha256-${hash(await readFile(join(docs, path)), 'base64')}',`));
  const [, version] = /VERSION = '([^']+)'/.exec(await readFile(join(docs, 'js/version.js'), 'utf8'));
  const build = `${version}-${hash(lines.join('\n'), 'hex').slice(0, 8)}`;
  const worker = await readFile(join(docs, 'sw.js'), 'utf8');
  return worker.replace(/(\/\/ <files>\n)[^]*(\/\/ <\/files>)/, (_, start, end) =>
    `${start}const BUILD = '${build}';\nconst FILES = {\n${lines.join('\n')}\n};\n${end}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await writeFile(join(DOCS, 'sw.js'), await buildServiceWorker());
}
