import { describe, expect, it } from 'vitest';

import { duplicate } from '../../../src/scenarios/duplicate.js';
import { fakeContext } from '../../fakes/context.js';
import { FakeProbe } from '../../fakes/probe.js';
import { FakeSender } from '../../fakes/sender.js';

const probe = (creditCount: number) =>
  new FakeProbe({ order_42: { status: 'paid', creditCount } });

describe('duplicate scenario', () => {
  it('delivers three times and passes with one credit', async () => {
    const sender = new FakeSender();

    const result = await duplicate.run(fakeContext({ probe: probe(1), sender }));

    expect(result.verdict).toBe('passed');
    expect(sender.sent).toHaveLength(3);
  });

  it('fails when the order is credited three times', async () => {
    const result = await duplicate.run(fakeContext({ probe: probe(3) }));
    expect(result.verdict).toBe('failed');
  });
});