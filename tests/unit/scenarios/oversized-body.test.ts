import { describe, expect, it } from 'vitest';

import { oversizedBody } from '../../../src/scenarios/oversized-body.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeSender } from '../../fakes/sender.js';

function senderReturning(status: number): FakeSender {
  const sender = new FakeSender();
  sender.behaviour = () => ({ status, durationMs: 1 });
  return sender;
}

describe('oversized-body scenario', () => {
  it('passes when the server refuses a payload that is too large', async () => {
    const sender = senderReturning(413);

    const result = await oversizedBody.run(fakeContext({ sender }));

    expect(result.verdict).toBe('passed');
    expect(sender.sent[0]?.request.body.length).toBeGreaterThan(200_000);
  });

  it('passes when the server accepts it', async () => {
    const result = await oversizedBody.run(fakeContext({ sender: senderReturning(200) }));

    expect(result.verdict).toBe('passed');
  });

  it('fails when the server crashes on the payload', async () => {
    const result = await oversizedBody.run(fakeContext({ sender: senderReturning(500) }));

    expect(result.verdict).toBe('failed');
    expect(result.reason).toContain('crashed');
  });

  it('does not need a probe', async () => {
    const result = await oversizedBody.run(
      fakeContext({ probe: null, sender: senderReturning(413) }),
    );

    expect(result.verdict).toBe('passed');
  });
});
