import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { z } from 'zod';

export class ConfigError extends Error {}

const fileSchema = z.object({
  provider: z.string().min(1).default('fedapay'),
  target: z.url().optional(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .default('XOF'),
  secretEnv: z.string().min(1).default('ZATURA_SECRET'),
  timeoutMs: z.number().int().positive().max(60_000).default(5000),
  lateDelayMs: z.number().int().min(0).max(600_000).default(5000),
  probe: z.url().optional(),
  probeWaitMs: z.number().int().min(0).max(60_000).default(0),
  probePollMs: z.number().int().min(10).max(5000).default(100),
  setup: z.url().optional(),
  concurrency: z.number().int().min(1).max(100).default(10),
});

const resolvedSchema = z.object({
  provider: z.string().min(1),
  target: z.url(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  secretEnv: z.string().min(1),
  timeoutMs: z.number().int().positive().max(60_000),
  lateDelayMs: z.number().int().min(0).max(600_000),
  probe: z.url().optional(),
  probeWaitMs: z.number().int().min(0).max(60_000),
  probePollMs: z.number().int().min(10).max(5000),
  setup: z.url().optional(),
  concurrency: z.number().int().min(1).max(100),
});

export interface Settings {
  readonly provider: string;
  readonly target: string;
  readonly currency: string;
  readonly secret: string;
  readonly timeoutMs: number;
  readonly lateDelayMs: number;
  readonly probe: string | null;
  readonly probeWaitMs: number;
  readonly probePollMs: number;
  readonly setup: string | null;
  readonly concurrency: number;
}

export interface LoadOptions {
  readonly cwd?: string;
  readonly configPath?: string;
  readonly provider?: string;
  readonly target?: string;
  readonly currency?: string;
  readonly timeoutMs?: number;
  readonly lateDelayMs?: number;
  readonly probeWaitMs?: number;
  readonly allowRemote?: boolean;
  readonly env?: NodeJS.ProcessEnv;
  readonly concurrency?: number;
}

function parseOrFail<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new ConfigError(`${label}: ${details}`);
  }
  return result.data;
}

function envInt(env: NodeJS.ProcessEnv, name: string, min = 1): number | undefined {
  const raw = env[name];
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min) {
    throw new ConfigError(`${name} must be an integer >= ${min}, got "${raw}"`);
  }
  return value;
}

function isLocalHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '::1' ||
    hostname === '[::1]' ||
    hostname.startsWith('127.')
  );
}

/** Refuses anything that is not localhost unless the user opted in. */
export function assertAllowedTarget(raw: string, allowRemote: boolean): void {
  const url = new URL(raw);

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ConfigError(`unsupported protocol "${url.protocol}"`);
  }
  if (allowRemote) return;
  if (!isLocalHost(url.hostname)) {
    throw new ConfigError(
      `refusing non-local target "${url.host}" (pass --allow-remote to override)`,
    );
  }
}

export function loadSettings(options: LoadOptions = {}): Settings {
  const cwd = options.cwd ?? process.cwd();
  const env = options.env ?? process.env;
  const configPath = resolve(cwd, options.configPath ?? 'zatura.config.json');

  let raw: unknown = {};
  try {
    raw = JSON.parse(readFileSync(configPath, 'utf8'));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT') {
      throw new ConfigError(`cannot read ${configPath}: ${(error as Error).message}`);
    }
  }

  const file = parseOrFail(fileSchema, raw, configPath);

  const merged = {
    provider: options.provider ?? env.ZATURA_PROVIDER ?? file.provider,
    target: options.target ?? env.ZATURA_TARGET ?? file.target,
    currency: options.currency ?? env.ZATURA_CURRENCY ?? file.currency,
    secretEnv: env.ZATURA_SECRET_ENV ?? file.secretEnv,
    timeoutMs: options.timeoutMs ?? envInt(env, 'ZATURA_TIMEOUT_MS') ?? file.timeoutMs,
    lateDelayMs: options.lateDelayMs ?? envInt(env, 'ZATURA_LATE_DELAY_MS', 0) ?? file.lateDelayMs,
    probe: env.ZATURA_PROBE ?? file.probe,
    probeWaitMs: options.probeWaitMs ?? envInt(env, 'ZATURA_PROBE_WAIT_MS', 0) ?? file.probeWaitMs,
    probePollMs: envInt(env, 'ZATURA_PROBE_POLL_MS', 10) ?? file.probePollMs,
    setup: env.ZATURA_SETUP ?? file.setup,
    concurrency: options.concurrency ?? envInt(env, 'ZATURA_CONCURRENCY') ?? file.concurrency,
  };

  if (merged.target === undefined) {
    throw new ConfigError(
      'no target: set "target" in zatura.config.json, ZATURA_TARGET, or --target',
    );
  }

  const settings = parseOrFail(resolvedSchema, merged, 'configuration');

  const secret = env[settings.secretEnv];
  if (secret === undefined || secret === '') {
    throw new ConfigError(
      `environment variable ${settings.secretEnv} is not set (it must hold the webhook secret)`,
    );
  }

  const allowRemote = options.allowRemote ?? false;
  assertAllowedTarget(settings.target, allowRemote);
  if (settings.probe !== undefined) {
    assertAllowedTarget(settings.probe, allowRemote);
  }
  if (settings.setup !== undefined) {
    assertAllowedTarget(settings.setup, allowRemote);
  }

  return {
    provider: settings.provider,
    target: settings.target,
    currency: settings.currency,
    secret,
    timeoutMs: settings.timeoutMs,
    lateDelayMs: settings.lateDelayMs,
    probe: settings.probe ?? null,
    probeWaitMs: settings.probeWaitMs,
    probePollMs: settings.probePollMs,
    setup: settings.setup ?? null,
    concurrency: settings.concurrency,
  };
}
