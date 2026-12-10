import { afterEach, describe, expect, it } from 'vitest';

import { runTest } from '../../src/cli/test.js';
import { assemble } from '../../src/cli/assemble.js';
import { startTarget, type Target } from './fake-target.js';

const SECRET = 'wh_sandbox_e2e';
const targets: Target[] = [];

afterEach(() => {
  for (const target of targets.splice(0)) target.close();
});

async function start(correct: boolean): Promise<Target> {
  const target = await startTarget({ correct, secret: SECRET, amount: 5000 });
  targets.push(target);
  return target;
}

function options(target: Target, withProbe = true) {
  return {
    amount: 5000,
    lateDelayMs: 0,
    allowRemote: false,
    json: true,
    target: target.url,
    env: {
      ZATURA_SECRET: SECRET,
      ...(withProbe ? { ZATURA_PROBE: target.probeUrl } : {}),
    } as NodeJS.ProcessEnv,
  };
}

describe('zatura test', () => {
  it('exits 0 against a correct server', async () => {
    const target = await start(true);

    expect(await runTest(options(target))).toBe(0);
  });

  it('exits 1 against a vulnerable server', async () => {
    const target = await start(false);

    expect(await runTest(options(target))).toBe(1);
  });

  it('exits 2 when the target is unreachable', async () => {
    const target = await start(true);
    target.close();

    expect(await runTest(options(target))).toBe(2);
  });

  it('exits 2 and reports unverified without a probe', async () => {
    const target = await start(true);

    expect(await runTest(options(target, false))).toBe(2);
  });

  it('prints a valid JSON report', async () => {
    const target = await start(true);
    const lines: string[] = [];
    const deps = { ...assemble(), log: (line: string) => lines.push(line), logError: () => {} };

    expect(await runTest(options(target), deps)).toBe(0);

    const report = JSON.parse(lines.join('\n')) as {
      verdict: string;
      scenarios: { id: string }[];
    };
    expect(report.verdict).toBe('passed');
    expect(report.scenarios.map((s) => s.id)).toContain('duplicate');
  });
});