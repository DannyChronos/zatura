import { describe, expect, it } from 'vitest';

import { concurrentMultiOrders } from '../../../src/scenarios/concurrent-multi-orders.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeProbe } from '../../fakes/probe.js';
import { FakeSender } from '../../fakes/sender.js';

const state = (status: string, creditCount: number) => ({ status, creditCount });

describe('concurrent-multi-orders scenario', () => {
  it('gives one credit to each of the parallel orders', async () => {
    const sender = new FakeSender();
    const probe = new FakeProbe({
      order_42_1: state('paid', 1),
      order_42_2: state('paid', 1),
      order_42_3: state('paid', 1),
    });

    const result = await concurrentMultiOrders.run(
      fakeContext({ probe, sender, concurrency: 3 }),
    );

    expect(result.verdict).toBe('passed');
    expect(sender.sent).toHaveLength(3);
  });

  it('fails when one order steals another order credit', async () => {
    const probe = new FakeProbe({
      order_42_1: state('paid', 2),
      order_42_2: state('pending', 0),
      order_42_3: state('paid', 1),
    });

    const result = await concurrentMultiOrders.run(
      fakeContext({ probe, concurrency: 3 }),
    );

    expect(result.verdict).toBe('failed');
    expect(result.reason).toContain('order_42_1');
  });

  it('fails when a delivery returns 5xx', async () => {
    const sender = new FakeSender();
    sender.behaviour = () => ({ status: 503, durationMs: 1 });
    const probe = new FakeProbe({ order_42_1: state('paid', 1) });

    const result = await concurrentMultiOrders.run(
      fakeContext({ probe, sender, concurrency: 1 }),
    );

    expect(result.verdict).toBe('failed');
    expect(result.reason).toContain('5xx');
  });

  it('stays unverified without a probe', async () => {
    const result = await concurrentMultiOrders.run(
      fakeContext({ probe: null, concurrency: 2 }),
    );

    expect(result.verdict).toBe('unverified');
  });
});
