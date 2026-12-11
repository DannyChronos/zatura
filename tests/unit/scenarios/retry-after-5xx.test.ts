import { describe, expect, it } from 'vitest';

import { retryAfterError } from '../../../src/scenarios/retry-after-5xx.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeProbe } from '../../fakes/probe.js';
import { FakeSender } from '../../fakes/sender.js';

const probe = (creditCount: number) =>
  new FakeProbe({ order_42: { status: 'paid', creditCount } });

describe('retry-after-5xx scenario', () => {
  it('passes when the retry keeps a single credit', async () => {
    const sender = new FakeSender();

    const result = await retryAfterError.run(fakeContext({ probe: probe(1), sender }));

    expect(result.verdict).toBe('passed');
    expect(sender.sent).toHaveLength(2);
    // Same request both times: a provider retry, not a new event.
    expect(sender.sent[0]?.request).toBe(sender.sent[1]?.request);
  });

  it('fails when the retry credits a second time', async () => {
    const result = await retryAfterError.run(fakeContext({ probe: probe(2) }));

    expect(result.verdict).toBe('failed');
    expect(result.reason).toContain('2');
  });

  it('fails when the retry keeps returning 5xx', async () => {
    const sender = new FakeSender();
    let calls = 0;
    sender.behaviour = () => {
      calls += 1;
      return { status: calls === 1 ? 200 : 500, durationMs: 1 };
    };

    const result = await retryAfterError.run(fakeContext({ probe: probe(1), sender }));

    expect(result.verdict).toBe('failed');
    expect(result.reason).toContain('500');
  });

  it('stays unverified without a probe', async () => {
    const result = await retryAfterError.run(fakeContext({ probe: null }));

    expect(result.verdict).toBe('unverified');
  });
});
