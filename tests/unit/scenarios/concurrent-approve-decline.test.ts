import { describe, expect, it } from 'vitest';

import { concurrentApproveDecline } from '../../../src/scenarios/concurrent-approve-decline.js';
import { FakeAdapter } from '../../fakes/adapter.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeProbe } from '../../fakes/probe.js';
import { FakeSender } from '../../fakes/sender.js';

const probe = (status: string, creditCount: number) =>
  new FakeProbe({ order_42: { status, creditCount } });

describe('concurrent-approve-decline scenario', () => {
  it('runs three rounds and accepts a single credit', async () => {
    const sender = new FakeSender();

    const result = await concurrentApproveDecline.run(
      fakeContext({ probe: probe('paid', 1), sender }),
    );

    expect(result.verdict).toBe('passed');
    expect(sender.sent).toHaveLength(6); // 3 rounds x (approved + declined)
  });

  it('accepts the decline winning, as long as nothing is credited', async () => {
    const result = await concurrentApproveDecline.run(
      fakeContext({ probe: probe('failed', 0) }),
    );

    expect(result.verdict).toBe('passed');
  });

  it('fails on a double credit', async () => {
    const result = await concurrentApproveDecline.run(
      fakeContext({ probe: probe('paid', 2) }),
    );

    expect(result.verdict).toBe('failed');
    expect(result.reason).toContain('2');
  });

  it('fails when the order is paid but nothing was credited', async () => {
    const result = await concurrentApproveDecline.run(
      fakeContext({ probe: probe('paid', 0) }),
    );

    expect(result.verdict).toBe('failed');
  });

  it('is skipped for a provider that never notifies a decline', async () => {
    const adapter = new FakeAdapter();
    adapter.statuses = ['approved'];
    const sender = new FakeSender();

    const result = await concurrentApproveDecline.run(
      fakeContext({ probe: probe('paid', 1), sender, adapter }),
    );

    expect(result.verdict).toBe('skipped');
    expect(sender.sent).toHaveLength(0);
  });
});
