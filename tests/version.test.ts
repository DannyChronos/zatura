import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { VERSION } from '../src/index.js';

describe('VERSION', () => {
    it('follows semver format', () => {
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

 it('stays in sync with package.json', () => {
    const packageJsonPath = fileURLToPath(
      new URL('../package.json', import.meta.url),
    );
    const pkg = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as {
      version: string;
    };

    expect(VERSION).toBe(pkg.version);
  });
});
