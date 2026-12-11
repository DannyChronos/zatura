import { describe, expect, it } from 'vitest';

import { malformedBody } from '../../../src/scenarios/malformed-body.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeProbe } from '../../fakes/probe.js';
import { FakeSender } from '../../fakes/sender.js';

const probe = (creditCount: number) =>
  new FakeProbe({ order_42: { status: 'pending', creditCount } });

function senderReturning(status: number): FakeSender {
  const sender = new FakeSender();
  sender.behaviour = () => ({ status, durationMs: 1 });
  return sender;
}

describe('malformed-body scenario', () => {
  it('passes when the server rejects the truncated body without crediting', async () => {
    const sender = senderReturning(400);

    const result = await malformedBody.run(fakeContext({ probe: probe(0), sender }));

    expect(result.verdict).toBe('passed');
    expect(sender.sent[0]?.request.body.length).toBeLessThan(100);
  });

  it('fails when the server crashes on a truncated body', async () => {
    const result = await malformedBody.run(
      fakeContext({ probe: probe(0), sender: senderReturning(500) }),
    );

    expect(result.verdict).toBe('failed');
    expect(result.reason).toContain('crashed');
  });

  it('fails when a truncated body is credited', async () => {
    const result = await malformedBody.run(
      fakeContext({ probe: probe(1), sender: senderReturning(400) }),
    );

    expect(result.verdict).toBe('failed');
    expect(result.reason).toContain('1');
  });
});
