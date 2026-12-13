import { describe, expect, it } from 'vitest';

import { runScenario } from '../../../src/application/run-scenario.js';
import type { OrderSetup, PreparedOrder } from '../../../src/domain/ports.js';
import { passed } from '../../../src/domain/result.js';
import type { Scenario } from '../../../src/domain/scenario.js';
import { fakeContext } from '../../fakes/context.js';

describe('runScenario with an order setup', () => {
  it('prepares the order before the scenario runs', async () => {
    const calls: string[] = [];
    const setup: OrderSetup = {
      async prepare(order: PreparedOrder) {
        calls.push(
          `prepare ${order.reference} ${order.amount} ${order.currency} ${order.settlement.status}`,
        );
      },
    };
    const scenario: Scenario = {
      id: 's',
      description: 's',
      async run() {
        calls.push('run');
        return passed('ok');
      },
    };

    const run = await runScenario(scenario, fakeContext({ setup }));

    expect(calls).toEqual(['prepare order_42 5000 XOF paid', 'run']);
    expect(run.result.verdict).toBe('passed');
  });

  it('reports unverified, and does not run the scenario, when the setup fails', async () => {
    const setup: OrderSetup = {
      async prepare() {
        throw new Error('setup answered 500 for "order_42"');
      },
    };
    let ran = false;
    const scenario: Scenario = {
      id: 's',
      description: 's',
      async run() {
        ran = true;
        return passed('ok');
      },
    };

    const run = await runScenario(scenario, fakeContext({ setup }));

    expect(ran).toBe(false);
    expect(run.result.verdict).toBe('unverified');
    expect(run.result.reason).toContain('setup answered 500');
  });

  it('does nothing when no setup is configured', async () => {
    const scenario: Scenario = { id: 's', description: 's', run: async () => passed('ok') };

    const run = await runScenario(scenario, fakeContext());

    expect(run.result.verdict).toBe('passed');
  });

  it('sends the settlement the scenario declares', async () => {
    const seen: PreparedOrder[] = [];
    const setup: OrderSetup = {
      async prepare(order) {
        seen.push(order);
      },
    };
    const scenario: Scenario = {
      id: 'forged',
      description: 'forged',
      settlement: (context) => ({ status: 'unpaid', amount: context.amount }),
      run: async () => passed('ok'),
    };

    await runScenario(scenario, fakeContext({ setup }));

    expect(seen[0]?.settlement).toEqual({ status: 'unpaid', amount: 5000 });
  });
});
