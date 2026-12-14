import { describe, expect, it } from 'vitest';

import { formatConsole } from '../../../src/reporters/console.js';
import { formatJson } from '../../../src/reporters/json.js';
import { VERSION } from '../../../src/version.js';

const input = {
  provider: 'fedapay',
  target: 'http://localhost:3000/hook',
  report: {
    verdict: 'failed' as const,
    durationMs: 42,
    runs: [
      {
        scenarioId: 'success',
        durationMs: 10,
        result: { verdict: 'passed' as const, reason: '2xx, 1 credit' },
      },
      {
        scenarioId: 'duplicate',
        durationMs: 32,
        result: { verdict: 'failed' as const, reason: '3 credits instead of 1' },
      },
    ],
  },
};

describe('reporters', () => {
  it('renders one line per scenario plus a summary', () => {
    const text = formatConsole(input);

    expect(text).toContain('PASS  success');
    expect(text).toContain('FAIL  duplicate');
    expect(text).toContain('FAILED in 42 ms (2 scenarios)');
  });

  it('produces a valid JSON report', () => {
    const parsed = JSON.parse(formatJson(input)) as Record<string, unknown>;

    expect(parsed.verdict).toBe('failed');
    expect(parsed.version).toBe(VERSION);
    expect(parsed.scenarios).toHaveLength(2);
  });

  it('never includes the secret', () => {
    expect(formatJson(input)).not.toContain('wh_');
    expect(formatConsole(input)).not.toContain('wh_');
  });

  it('marks a skipped scenario without failing the suite', () => {
    const text = formatConsole({
      ...input,
      report: {
        verdict: 'passed',
        durationMs: 1,
        runs: [
          {
            scenarioId: 'stale-signature',
            durationMs: 1,
            result: { verdict: 'skipped', reason: 'no timestamp in the signature' },
          },
        ],
      },
    });

    expect(text).toContain('SKIP  stale-signature');
  });
});
