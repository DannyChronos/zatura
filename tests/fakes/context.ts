import type { ScenarioContext } from '../../src/domain/scenario.js';
import { FakeAdapter } from './adapter.js';
import type { OrderSetup, StateProbe } from '../../src/domain/ports.js';
import { FakeClock } from './clock.js';
import { FakeIds } from './ids.js';
import { FakeSender } from './sender.js';

export interface ContextOptions {
  readonly reference?: string;
  readonly amount?: number;
  readonly probe?: StateProbe | null;
  readonly sender?: FakeSender;
  readonly adapter?: FakeAdapter;
  readonly clock?: FakeClock;
  readonly ids?: FakeIds;
  readonly lateDelayMs?: number;
  readonly currency?: string;
  readonly concurrency?: number;
  readonly probeWaitMs?: number;
  readonly probePollMs?: number;
  readonly setup?: OrderSetup | null;
}

export function fakeContext(options: ContextOptions = {}): ScenarioContext {
  return {
    reference: options.reference ?? 'order_42',
    amount: options.amount ?? 5000,
    secret: 'wh_test',
    target: 'http://localhost:3000/webhooks/fedapay',
    currency: options.currency ?? 'XOF',
    timeoutMs: 5000,
    adapter: options.adapter ?? new FakeAdapter(),
    sender: options.sender ?? new FakeSender(),
    clock: options.clock ?? new FakeClock(),
    ids: options.ids ?? new FakeIds(),
    probe: options.probe ?? null,
    lateDelayMs: options.lateDelayMs ?? 30_000,
    concurrency: options.concurrency ?? 10,
    probeWaitMs: options.probeWaitMs ?? 0,
    probePollMs: options.probePollMs ?? 100,
    setup: options.setup ?? null,
  };
}
