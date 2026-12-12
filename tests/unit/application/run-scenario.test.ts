import { describe, expect, it } from 'vitest';

import { runScenario } from '../../../src/application/run-scenario.js';
import { passed } from '../../../src/domain/result.js';
import type { Scenario } from '../../../src/domain/scenario.js';
import { FakeClock } from '../../fakes/clock.js';
import { fakeContext } from '../../fakes/context.js';

function scenario(id: string, run: Scenario['run']): Scenario {
  return { id, description: id, run };
}

describe('runScenario', () => {
  it('reports the scenario id and verdict', async () => {
    const run = await runScenario(
      scenario('ok', async () => passed('fine')),
      fakeContext(),
    );

    expect(run.scenarioId).toBe('ok');
    expect(run.result).toEqual({ verdict: 'passed', reason: 'fine' });
  });

  it('measures duration with the clock', async () => {
    const clock = new FakeClock();
    const slow = scenario('slow', async (context) => {
      await context.clock.sleep(120);
      return passed('ok');
    });

    const run = await runScenario(slow, fakeContext({ clock }));

    expect(run.durationMs).toBe(120);
  });

  it('turns a crash into a failed result', async () => {
    const boom = scenario('boom', async () => {
      throw new Error('boom');
    });

    const run = await runScenario(boom, fakeContext());

    expect(run.result.verdict).toBe('failed');
    expect(run.result.reason).toContain('boom');
  });

  it('survives a thrown non-Error', async () => {
    const weird = scenario('weird', async () => {
      throw 'nope';
    });

    const run = await runScenario(weird, fakeContext());

    expect(run.result.verdict).toBe('failed');
    expect(run.result.reason).toContain('nope');
  });
});
