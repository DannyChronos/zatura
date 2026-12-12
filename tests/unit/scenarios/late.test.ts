import { describe, expect, it } from 'vitest';

import { late } from '../../../src/scenarios/late.js';
import { FakeClock } from '../../fakes/clock.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeProbe } from '../../fakes/probe.js';

describe('late scenario', () => {
  it('waits then passes when the payment is credited', async () => {
    const clock = new FakeClock();
    const probe = new FakeProbe({ order_42: { status: 'paid', creditCount: 1 } });

    const result = await late.run(fakeContext({ probe, clock, lateDelayMs: 60_000 }));

    expect(result.verdict).toBe('passed');
    expect(clock.sleeps).toEqual([60_000]);
  });

  it('fails when the late payment is lost', async () => {
    const probe = new FakeProbe({ order_42: { status: 'pending', creditCount: 0 } });

    const result = await late.run(fakeContext({ probe }));

    expect(result.verdict).toBe('failed');
    expect(result.reason).toContain('lost');
  });
});
