import { describe, expect, it } from 'vitest';

import { aggregateVerdict, runSuite } from '../../../src/application/run-suite.js';
import { failed, passed, unverified } from '../../../src/domain/result.js';
import type { Scenario } from '../../../src/domain/scenario.js';
import { fakeContext } from '../../fakes/context.js';

function fixed(id: string, run: Scenario['run']): Scenario {
  return { id, description: id, run };
}

describe('aggregateVerdict', () => {
  it('passes when every verdict passed', () => {
    expect(aggregateVerdict(['passed', 'passed'])).toBe('passed');
  });

  it('fails if any verdict failed', () => {
    expect(aggregateVerdict(['passed', 'unverified', 'failed'])).toBe('failed');
  });

  it('is unverified when nothing failed but something is unknown', () => {
    expect(aggregateVerdict(['passed', 'unverified'])).toBe('unverified');
  });

  it('is unverified for an empty suite', () => {
    expect(aggregateVerdict([])).toBe('unverified');
  });
});

describe('runSuite', () => {
  it('runs every scenario and aggregates', async () => {
    const order: string[] = [];
    const suite = [
      fixed('a', async () => {
        order.push('a');
        return passed('a ok');
      }),
      fixed('b', async () => {
        order.push('b');
        return failed('b ko');
      }),
    ];

    const report = await runSuite(suite, () => fakeContext());

    expect(order).toEqual(['a', 'b']);
    expect(report.runs).toHaveLength(2);
    expect(report.verdict).toBe('failed');
  });

  it('gives each scenario its own context', async () => {
    const suite = [
      fixed('a', async () => unverified('unknown')),
      fixed('b', async () => passed('ok')),
    ];
    const references: string[] = [];

    await runSuite(suite, (scenario) => {
      const context = fakeContext({ reference: `order_${scenario.id}` });
      references.push(context.reference);
      return context;
    });

    expect(references).toEqual(['order_a', 'order_b']);
  });

  it('sums durations', async () => {
    const suite = [fixed('a', async () => passed('ok'))];

    const report = await runSuite(suite, () => fakeContext());

    expect(report.durationMs).toBe(0);
  });

  it('keeps passed when only some scenarios were skipped', () => {
    expect(aggregateVerdict(['passed', 'skipped'])).toBe('passed');
  });

  it('is skipped when nothing was executed at all', () => {
    expect(aggregateVerdict(['skipped', 'skipped'])).toBe('skipped');
  });
});
