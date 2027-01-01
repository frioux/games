// Writes the service workers, sw.js for all the games and <game>/sw.js for each alone: `npm run offline`.
// sw.test.js fails when they are out of date.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('./', import.meta.url);
const SHIPPED = /\.(html|js|css|json|webmanifest|svg|png|woff2?)$/;
// Tests, tools, and the workers themselves, which the browser keeps by its own means.
const LEFT_OUT = /(^|\/)(gallery\.html|[^/]+\.test\.js|sw\.js|worker\.js|sw\.build\.js|package(-lock)?\.json)$/;

function walk(dir = '') {
  return readdirSync(new URL(dir, ROOT), { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') return [];
    return entry.isDirectory() ? walk(`${dir}${entry.name}/`) : [dir + entry.name];
  });
}

export const files = () => walk().filter((file) => SHIPPED.test(file) && !LEFT_OUT.test(file)).sort();

export const games = () => files().filter((file) => /^[^/]+\/index\.html$/.test(file)).map((file) => file.split('/')[0]);

/** What one game needs to run by itself: its own folder and the scripts that all the games share. */
export const filesOf = (game) => files().filter((file) => file.startsWith(`${game}/`) || /^[^/]+\.js$/.test(file));

const hash = (file) => createHash('sha256').update(readFileSync(new URL(file, ROOT))).digest('base64');

function worker(about, cache, home, list) {
  const lines = list.map((file) => `  '${file}': '${hash(file)}',\n`).join('');
  return `// ${about} Written by sw.build.js: run \`npm run offline\`.
const CACHE = '${cache}';
const HOME = '${home}';
const FILES = {
${lines}};
importScripts('${home}worker.js');
`;
}

/** Every worker as it should be for the files as they are now, by path. offline.js knows the cache names. */
export const built = () => ({
  'sw.js': worker('Keeps every game on the device.', 'pocket-games', './', files()),
  ...Object.fromEntries(games().map((game) => [
    `${game}/sw.js`, worker('Keeps this game alone on the device.', `pocket-games/${game}`, '../', filesOf(game)),
  ])),
});

export const current = (path) => (existsSync(new URL(path, ROOT)) ? readFileSync(new URL(path, ROOT), 'utf8') : '');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [path, text] of Object.entries(built())) writeFileSync(new URL(path, ROOT), text);
}
