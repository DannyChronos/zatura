import { describe, expect, it } from 'vitest';

import { amountMismatch } from '../../../src/scenarios/amount-mismatch.js';
import { FakeAdapter } from '../../fakes/adapter.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeProbe } from '../../fakes/probe.js';

describe('amount-mismatch scenario', () => {
  it('passes when the lower amount credits nothing', async () => {
    const adapter = new FakeAdapter();
    const probe = new FakeProbe({ order_42: { status: 'pending', creditCount: 0 } });

    const result = await amountMismatch.run(fakeContext({ adapter, probe }));

    expect(result.verdict).toBe('passed');
    expect(adapter.built[0]?.event.amount).toBe(4000);
  });

  it('fails when the server credits the lower amount', async () => {
    const probe = new FakeProbe({ order_42: { status: 'paid', creditCount: 1 } });

    const result = await amountMismatch.run(fakeContext({ probe }));

    expect(result.verdict).toBe('failed');
  });
});
