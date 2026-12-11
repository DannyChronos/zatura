import { describe, expect, it } from 'vitest';

import { concurrentDuplicate } from '../../../src/scenarios/concurrent-duplicate.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeProbe } from '../../fakes/probe.js';
import { FakeSender } from '../../fakes/sender.js';

const probe = (creditCount: number) =>
  new FakeProbe({ order_42: { status: 'paid', creditCount } });

describe('concurrent-duplicate scenario', () => {
  it('sends N identical requests in parallel and passes with one credit', async () => {
    const sender = new FakeSender();

    const result = await concurrentDuplicate.run(
      fakeContext({ probe: probe(1), sender, concurrency: 10 }),
    );

    expect(result.verdict).toBe('passed');
    expect(sender.sent).toHaveLength(10);
    // One request object reused: byte-for-byte identical deliveries.
    expect(new Set(sender.sent.map((sent) => sent.request)).size).toBe(1);
  });

  it('fails when the order is credited more than once', async () => {
    const result = await concurrentDuplicate.run(
      fakeContext({ probe: probe(2), concurrency: 10 }),
    );

    expect(result.verdict).toBe('failed');
    expect(result.reason).toContain('2');
  });

  it('fails when a delivery returns 5xx', async () => {
    const sender = new FakeSender();
    let calls = 0;
    sender.behaviour = () => {
      calls += 1;
      return { status: calls === 3 ? 500 : 200, durationMs: 1 };
    };

    const result = await concurrentDuplicate.run(
      fakeContext({ probe: probe(1), sender, concurrency: 10 }),
    );

    expect(result.verdict).toBe('failed');
    expect(result.reason).toContain('5xx');
  });

  it('stays unverified without a probe', async () => {
    const result = await concurrentDuplicate.run(
      fakeContext({ probe: null, concurrency: 10 }),
    );

    expect(result.verdict).toBe('unverified');
  });
});
