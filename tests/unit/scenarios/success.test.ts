import { describe, expect, it } from 'vitest';

import { success } from '../../../src/scenarios/success.js';
import { FakeAdapter } from '../../fakes/adapter.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeProbe } from '../../fakes/probe.js';
import { FakeSender } from '../../fakes/sender.js';

describe('success scenario', () => {
  it('passes when the server accepts and credits once', async () => {
    const probe = new FakeProbe({ order_42: { status: 'paid', creditCount: 1 } });
    const sender = new FakeSender();

    const result = await success.run(fakeContext({ probe, sender }));

    expect(result.verdict).toBe('passed');
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.request.body).toContain('order_42');
  });

  it('fails when the server answers 500', async () => {
    const probe = new FakeProbe({ order_42: { status: 'paid', creditCount: 1 } });
    const sender = new FakeSender();
    sender.behaviour = () => ({ status: 500, durationMs: 3 });

    const result = await success.run(fakeContext({ probe, sender }));

    expect(result.verdict).toBe('failed');
    expect(result.reason).toContain('500');
  });

  it('fails against a server that never credits', async () => {
    const probe = new FakeProbe({ order_42: { status: 'pending', creditCount: 0 } });

    const result = await success.run(fakeContext({ probe }));

    expect(result.verdict).toBe('failed');
  });

  it('fails when the order is paid twice', async () => {
    const probe = new FakeProbe({ order_42: { status: 'paid', creditCount: 2 } });

    const result = await success.run(fakeContext({ probe }));

    expect(result.verdict).toBe('failed');
    expect(result.reason).toContain('2');
  });

  it('stays unverified without a probe', async () => {
    const result = await success.run(fakeContext({ probe: null }));

    expect(result.verdict).toBe('unverified');
  });

  it('stays unverified when the probe fails', async () => {
    const result = await success.run(fakeContext({ probe: new FakeProbe() }));

    expect(result.verdict).toBe('unverified');
    expect(result.reason).toContain('order_42');
  });

  it('mints a new event id on every run', async () => {
    const adapter = new FakeAdapter();
    const context = fakeContext({
      adapter,
      probe: new FakeProbe({ order_42: { status: 'paid', creditCount: 1 } }),
    });

    await success.run(context);
    await success.run(context);

    expect(adapter.built.map((entry) => entry.event.id)).toEqual(['700000001', '700000002']);
  });
});
