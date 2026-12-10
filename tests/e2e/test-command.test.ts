import { afterEach, describe, expect, it } from 'vitest';

import { startFixedServer } from '../../examples/express-server/fixed.js';
import { startVulnerableServer } from '../../examples/express-server/vulnerable.js';
import { assemble } from '../../src/cli/assemble.js';
import { runTest } from '../../src/cli/test.js';

const SECRET = 'wh_sandbox_e2e';
const AMOUNT = 5000;

interface Report {
  readonly verdict: string;
  readonly scenarios: readonly { readonly id: string; readonly verdict: string }[];
}

interface Target {
  readonly url: string;
  readonly probeUrl: string;
  readonly close: () => Promise<void>;
}

const closers: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});

async function fixed(): Promise<Target> {
  const running = await startFixedServer({
    secret: SECRET,
    expectedAmount: AMOUNT,
    confirm: async () => true,
  });
  closers.push(running.close);
  return running;
}

async function vulnerable(): Promise<Target> {
  const running = await startVulnerableServer();
  closers.push(running.close);
  return running;
}

function options(target: Target, probeUrl: string | null) {
  return {
    amount: AMOUNT,
    lateDelayMs: 0,
    allowRemote: false,
    json: true,
    target: target.url,
    env: {
      ZATURA_SECRET: SECRET,
      ...(probeUrl === null ? {} : { ZATURA_PROBE: probeUrl }),
    } as NodeJS.ProcessEnv,
  };
}

async function run(target: Target, withProbe = true) {
  const lines: string[] = [];
  const deps = {
    ...assemble(),
    log: (line: string) => lines.push(line),
    logError: () => {},
  };

  const code = await runTest(options(target, withProbe ? target.probeUrl : null), deps);

  return { code, report: JSON.parse(lines.join('\n')) as Report };
}

describe('zatura test against the example servers', () => {
  it('passes every scenario on the fixed server', async () => {
    const { code, report } = await run(await fixed());

    expect(code).toBe(0);
    expect(report.verdict).toBe('passed');
    expect(report.scenarios).toHaveLength(8);
    expect(report.scenarios.every((scenario) => scenario.verdict === 'passed')).toBe(true);
  });

  it('fails at least four scenarios on the vulnerable server', async () => {
    const { code, report } = await run(await vulnerable());

    const failed = report.scenarios
      .filter((scenario) => scenario.verdict === 'failed')
      .map((scenario) => scenario.id);

    expect(code).toBe(1);
    expect(report.verdict).toBe('failed');
    expect(failed.length).toBeGreaterThanOrEqual(4);
    expect(failed).toEqual(
      expect.arrayContaining([
        'duplicate',
        'bad-signature',
        'stale-signature',
        'amount-mismatch',
      ]),
    );
  });

  it('exits 2 when the target is unreachable', async () => {
    const target = await fixed();
    await target.close();
    closers.pop();

    const lines: string[] = [];
    const deps = {
      ...assemble(),
      log: (line: string) => lines.push(line),
      logError: () => {},
    };

    expect(await runTest(options(target, target.probeUrl), deps)).toBe(2);
  });

  it('exits 2 and stays unverified without a probe', async () => {
    const { code, report } = await run(await fixed(), false);

    expect(code).toBe(2);
    expect(report.verdict).toBe('unverified');
  });
});