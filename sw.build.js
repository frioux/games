// Writes the list of files into sw.js: `npm run offline`. sw.test.js fails when the list is out of date.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('./', import.meta.url);
const SHIPPED = /\.(html|js|css|json|webmanifest|svg|png|woff2?)$/;
// Tests, tools, and the worker itself, which the browser keeps by its own means.
const LEFT_OUT = /(^|\/)(gallery\.html|[^/]+\.test\.js|sw\.js|sw\.build\.js|package(-lock)?\.json)$/;
const BLOCK = /(\/\* FILES: .*? \*\/\n)[\s\S]*?(\/\* end FILES \*\/)/;

function walk(dir = '') {
  return readdirSync(new URL(dir, ROOT), { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') return [];
    return entry.isDirectory() ? walk(`${dir}${entry.name}/`) : [dir + entry.name];
  });
}

export const files = () => walk().filter((file) => SHIPPED.test(file) && !LEFT_OUT.test(file)).sort();

const hash = (file) => createHash('sha256').update(readFileSync(new URL(file, ROOT))).digest('base64');

export const current = () => readFileSync(new URL('sw.js', ROOT), 'utf8');

/** sw.js as it should be for the files as they are now. */
export function built() {
  const lines = files().map((file) => `  '${file}': '${hash(file)}',\n`).join('');
  return current().replace(BLOCK, (_, start, end) => `${start}const FILES = {\n${lines}};\n${end}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL('sw.js', ROOT), built());
