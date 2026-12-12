import { describe, expect, it } from 'vitest';

import { staleSignature } from '../../../src/scenarios/stale-signature.js';
import { FakeAdapter } from '../../fakes/adapter.js';
import { FakeClock } from '../../fakes/clock.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeProbe } from '../../fakes/probe.js';
import { FakeSender } from '../../fakes/sender.js';

const probe = new FakeProbe({ order_42: { status: 'pending', creditCount: 0 } });

function rejecting() {
  const sender = new FakeSender();
  sender.behaviour = () => ({ status: 403, durationMs: 1 });
  return sender;
}

describe('stale-signature scenario', () => {
  it('signs one hour in the past and passes when rejected', async () => {
    const clock = new FakeClock();
    const sender = rejecting();

    const result = await staleSignature.run(fakeContext({ probe, sender, clock }));

    expect(result.verdict).toBe('passed');
    const header = sender.sent[0]?.request.headers['x-fake-signature'] ?? '';
    const timestamp = Number(/t=(\d+)/.exec(header)?.[1]);
    expect(Math.floor(clock.now().getTime() / 1000) - timestamp).toBe(3600);
  });

  it('fails when the server accepts a one-hour-old signature', async () => {
    const result = await staleSignature.run(fakeContext({ probe }));
    expect(result.verdict).toBe('failed');
  });

  it('is skipped for a provider without a timestamp in the signature', async () => {
    const adapter = new FakeAdapter();
    adapter.signerIncludesTimestamp = false;
    const sender = rejecting();

    const result = await staleSignature.run(fakeContext({ probe, sender, adapter }));

    expect(result.verdict).toBe('skipped');
    expect(sender.sent).toHaveLength(0);
  });
});
