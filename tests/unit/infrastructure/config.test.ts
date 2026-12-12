import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  assertAllowedTarget,
  ConfigError,
  loadSettings,
} from '../../../src/infrastructure/config.js';

const SECRET = { ZATURA_SECRET: 'wh_test' } as NodeJS.ProcessEnv;

describe('loadSettings', () => {
  it('applies defaults when only the secret is provided', () => {
    const dir = mkdtempSync(join(tmpdir(), 'zatura-'));
    writeFileSync(
      join(dir, 'zatura.config.json'),
      JSON.stringify({ target: 'http://localhost:3000/hook' }),
    );

    const settings = loadSettings({ cwd: dir, env: SECRET });

    expect(settings.provider).toBe('fedapay');
    expect(settings.timeoutMs).toBe(5000);
    expect(settings.probe).toBeNull();
    expect(settings.secret).toBe('wh_test');
  });

  it('prefers CLI over env over file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'zatura-'));
    writeFileSync(
      join(dir, 'zatura.config.json'),
      JSON.stringify({ target: 'http://localhost:1111/hook', timeoutMs: 1000 }),
    );

    const settings = loadSettings({
      cwd: dir,
      target: 'http://localhost:3333/hook',
      timeoutMs: 3000,
      env: { ...SECRET, ZATURA_TARGET: 'http://localhost:2222/hook', ZATURA_TIMEOUT_MS: '2000' },
    });

    expect(settings.target).toBe('http://localhost:3333/hook');
    expect(settings.timeoutMs).toBe(3000);
  });

  it('prefers the CLI provider over the environment and the file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'zatura-'));
    writeFileSync(
      join(dir, 'zatura.config.json'),
      JSON.stringify({ provider: 'fedapay', target: 'http://localhost:3000/h' }),
    );

    expect(loadSettings({ cwd: dir, env: SECRET }).provider).toBe('fedapay');
    expect(
      loadSettings({ cwd: dir, env: { ...SECRET, ZATURA_PROVIDER: 'paystack' } }).provider,
    ).toBe('paystack');
    expect(loadSettings({ cwd: dir, provider: 'paystack', env: SECRET }).provider).toBe('paystack');
  });

  it('fails when the target is missing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'zatura-'));

    expect(() => loadSettings({ cwd: dir, env: SECRET })).toThrow(/no target/);
  });

  it('fails when the secret variable is empty', () => {
    const dir = mkdtempSync(join(tmpdir(), 'zatura-'));
    writeFileSync(
      join(dir, 'zatura.config.json'),
      JSON.stringify({ target: 'http://localhost:3000/h' }),
    );

    expect(() => loadSettings({ cwd: dir, env: {} })).toThrow(/ZATURA_SECRET is not set/);
  });

  it('reports a broken config file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'zatura-'));
    writeFileSync(join(dir, 'zatura.config.json'), '{ not json');

    expect(() => loadSettings({ cwd: dir, env: SECRET })).toThrow(ConfigError);
  });
});

describe('assertAllowedTarget', () => {
  it.each(['http://localhost:3000/h', 'http://127.0.0.1:3000/h', 'http://[::1]:3000/h'])(
    'allows %s',
    (target) => {
      expect(() => assertAllowedTarget(target, false)).not.toThrow();
    },
  );

  it('refuses a remote host', () => {
    expect(() => assertAllowedTarget('https://example.com/hook', false)).toThrow(/non-local/);
  });

  it('allows a remote host with --allow-remote', () => {
    expect(() => assertAllowedTarget('https://example.com/hook', true)).not.toThrow();
  });

  it('refuses a non-http protocol', () => {
    expect(() => assertAllowedTarget('ftp://localhost/h', true)).toThrow(/protocol/);
  });

  it('defaults the currency to XOF and lets the environment override it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'zatura-'));
    writeFileSync(
      join(dir, 'zatura.config.json'),
      JSON.stringify({ target: 'http://localhost:3000/h' }),
    );

    expect(loadSettings({ cwd: dir, env: SECRET }).currency).toBe('XOF');
    expect(loadSettings({ cwd: dir, env: { ...SECRET, ZATURA_CURRENCY: 'NGN' } }).currency).toBe(
      'NGN',
    );
  });
});
