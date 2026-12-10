import { describe, expect, it } from 'vitest';

import { declined } from '../../../src/scenarios/declined.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeProbe } from '../../fakes/probe.js';
import { FakeSender } from '../../fakes/sender.js';

const probe = (status: string, creditCount: number) =>
  new FakeProbe({ order_42: { status, creditCount } });

describe('declined scenario', () => {
  it('passes when the server credits nothing', async () => {
    const result = await declined.run(fakeContext({ probe: probe('pending', 0) }));
    expect(result.verdict).toBe('passed');
  });

  it('fails when a declined payment is credited', async () => {
    const result = await declined.run(fakeContext({ probe: probe('pending', 1) }));
    expect(result.verdict).toBe('failed');
  });

  it('fails when the server rejects the notification', async () => {
    const sender = new FakeSender();
    sender.behaviour = () => ({ status: 400, durationMs: 1 });

    const result = await declined.run(fakeContext({ probe: probe('pending', 0), sender }));
    expect(result.verdict).toBe('failed');
  });
});