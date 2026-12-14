// Copies the version from package.json into src/version.ts.
// `changeset version` only bumps package.json; this keeps the constant in step
// (tests/version.test.ts fails the build otherwise).
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const file = new URL('../src/version.ts', import.meta.url);
const source = readFileSync(file, 'utf8');
const updated = source.replace(
  /export const VERSION = '[^']*';/,
  `export const VERSION = '${version}';`,
);

if (updated === source) {
  process.stdout.write(`src/version.ts already at ${version}\n`);
} else {
  writeFileSync(file, updated);
  process.stdout.write(`src/version.ts set to ${version}\n`);
}
