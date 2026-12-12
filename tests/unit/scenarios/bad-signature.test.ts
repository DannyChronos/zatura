import { describe, expect, it } from 'vitest';

import { badSignature } from '../../../src/scenarios/bad-signature.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeProbe } from '../../fakes/probe.js';
import { FakeSender } from '../../fakes/sender.js';

const probe = new FakeProbe({ order_42: { status: 'pending', creditCount: 0 } });
const rejecting = () => {
  const sender = new FakeSender();
  sender.behaviour = () => ({ status: 401, durationMs: 1 });
  return sender;
};

describe('bad-signature scenario', () => {
  it('passes when the server rejects the forged signature', async () => {
    const sender = rejecting();
    const result = await badSignature.run(fakeContext({ probe, sender }));

    expect(result.verdict).toBe('passed');
    expect(sender.sent[0]?.request.headers['x-fake-signature']).toContain('s=0000');
  });

  it('fails when the server accepts a forged signature', async () => {
    const result = await badSignature.run(fakeContext({ probe }));
    expect(result.verdict).toBe('failed');
  });
});
