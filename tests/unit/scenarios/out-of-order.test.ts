import { describe, expect, it } from 'vitest';

import { outOfOrder } from '../../../src/scenarios/out-of-order.js';
import { FakeAdapter } from '../../fakes/adapter.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeProbe } from '../../fakes/probe.js';

describe('out-of-order scenario', () => {
  it('keeps the order paid and sends the decline with the same id', async () => {
    const adapter = new FakeAdapter();
    const probe = new FakeProbe({ order_42: { status: 'paid', creditCount: 1 } });

    const result = await outOfOrder.run(fakeContext({ adapter, probe }));

    expect(result.verdict).toBe('passed');
    expect(adapter.built.map((entry) => entry.event.id)).toEqual(['700000001', '700000001']);
    expect(adapter.built[1]?.event.occurredAt.getTime()).toBeLessThan(
      adapter.built[0]?.event.occurredAt.getTime() ?? 0,
    );
  });

  it('fails when the older decline un-pays the order', async () => {
    const probe = new FakeProbe({ order_42: { status: 'pending', creditCount: 0 } });

    const result = await outOfOrder.run(fakeContext({ probe }));

    expect(result.verdict).toBe('failed');
  });

  it('is skipped for a provider that never notifies a decline', async () => {
    const adapter = new FakeAdapter();
    adapter.statuses = ['approved'];

    const result = await outOfOrder.run(fakeContext({ adapter }));

    expect(result.verdict).toBe('skipped');
    expect(adapter.built).toHaveLength(0);
  });
});
