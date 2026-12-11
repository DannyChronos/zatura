import { describe, expect, it } from 'vitest';

import { badContentType } from '../../../src/scenarios/bad-content-type.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeProbe } from '../../fakes/probe.js';
import { FakeSender } from '../../fakes/sender.js';

const probe = (status: string, creditCount: number) =>
  new FakeProbe({ order_42: { status, creditCount } });

function senderReturning(status: number): FakeSender {
  const sender = new FakeSender();
  sender.behaviour = () => ({ status, durationMs: 1 });
  return sender;
}

describe('bad-content-type scenario', () => {
  it('passes when the server refuses a text/plain body', async () => {
    const sender = senderReturning(415);

    const result = await badContentType.run(fakeContext({ probe: probe('pending', 0), sender }));

    expect(result.verdict).toBe('passed');
    expect(sender.sent[0]?.request.headers['content-type']).toBe('text/plain');
  });

  it('passes when the server ignores the header but credits exactly once', async () => {
    const result = await badContentType.run(
      fakeContext({ probe: probe('paid', 1), sender: senderReturning(200) }),
    );

    expect(result.verdict).toBe('passed');
  });

  it('fails when the server crashes on a wrong content type', async () => {
    const result = await badContentType.run(
      fakeContext({ probe: probe('pending', 0), sender: senderReturning(500) }),
    );

    expect(result.verdict).toBe('failed');
    expect(result.reason).toContain('crashed');
  });

  it('fails when the event is rejected but still credited', async () => {
    const result = await badContentType.run(
      fakeContext({ probe: probe('paid', 1), sender: senderReturning(415) }),
    );

    expect(result.verdict).toBe('failed');
  });
});
