import { describe, expect, it } from 'vitest';

import type { ProbeState, StateProbe } from '../../../src/domain/ports.js';
import { probeState } from '../../../src/scenarios/support.js';
import { FakeClock } from '../../fakes/clock.js';
import { fakeContext } from '../../fakes/context.js';

/** A probe whose answer depends on the fake clock, like a queue crediting later. */
function creditsAt(clock: FakeClock, creditAtMs: number): StateProbe & { reads: number } {
  const start = clock.now().getTime();
  const probe = {
    reads: 0,
    async read(): Promise<ProbeState> {
      probe.reads += 1;
      const credited = clock.now().getTime() - start >= creditAtMs;
      return credited ? { status: 'paid', creditCount: 1 } : { status: 'pending', creditCount: 0 };
    },
  };
  return probe;
}

describe('probeState', () => {
  it('reads once when no wait is configured', async () => {
    const clock = new FakeClock();
    const probe = creditsAt(clock, 300);

    const outcome = await probeState(fakeContext({ clock, probe: probe }));

    expect(probe.reads).toBe(1);
    expect(outcome).toEqual({ kind: 'state', state: { status: 'pending', creditCount: 0 } });
  });

  it('waits for a credit that lands after the response', async () => {
    const clock = new FakeClock();
    const probe = creditsAt(clock, 300);

    const outcome = await probeState(
      fakeContext({ clock, probe: probe, probeWaitMs: 3000, probePollMs: 100 }),
    );

    expect(outcome).toEqual({ kind: 'state', state: { status: 'paid', creditCount: 1 } });
    // Returned as soon as the credited state was stable, not after the full delay.
    expect(clock.sleeps.reduce((total, ms) => total + ms, 0)).toBeLessThan(1000);
  });

  it('waits the whole delay when nothing is credited, so a late credit is not missed', async () => {
    const clock = new FakeClock();
    const probe = creditsAt(clock, 10_000);

    const outcome = await probeState(
      fakeContext({ clock, probe: probe, probeWaitMs: 1000, probePollMs: 100 }),
    );

    expect(outcome).toEqual({ kind: 'state', state: { status: 'pending', creditCount: 0 } });
    expect(clock.sleeps.reduce((total, ms) => total + ms, 0)).toBeGreaterThanOrEqual(1000);
  });

  it('catches a credit that arrives late in the window', async () => {
    const clock = new FakeClock();
    const probe = creditsAt(clock, 800);

    const outcome = await probeState(
      fakeContext({ clock, probe: probe, probeWaitMs: 2000, probePollMs: 100 }),
    );

    expect(outcome).toMatchObject({ kind: 'state', state: { creditCount: 1 } });
  });

  it('keeps polling through probe errors and reports the last one', async () => {
    const clock = new FakeClock();
    const probe: StateProbe = {
      async read() {
        throw new Error('probe answered 404');
      },
    };

    const outcome = await probeState(
      fakeContext({ clock, probe, probeWaitMs: 500, probePollMs: 100 }),
    );

    expect(outcome).toEqual({ kind: 'error', message: 'probe answered 404' });
    expect(clock.sleeps.length).toBeGreaterThan(1);
  });

  it('reads the reference it is given', async () => {
    const reads: string[] = [];
    const probe: StateProbe = {
      async read(reference) {
        reads.push(reference);
        return { status: 'paid', creditCount: 1 };
      },
    };

    await probeState(fakeContext({ probe }), 'order_42_7');

    expect(reads).toEqual(['order_42_7']);
  });
});
