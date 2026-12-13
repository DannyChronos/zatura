import type {
  Clock,
  HttpSender,
  IdGenerator,
  OrderSetup,
  Settlement,
  StateProbe,
} from './ports.js';
import type { ScenarioResult } from './result.js';
import type { ProviderAdapter } from './webhook.js';

export interface ScenarioContext {
  /** Order reference the scenario acts on. */
  readonly reference: string;
  /** Order amount, in FCFA. */
  readonly amount: number;
  /** ISO 4217 code used to build events. */
  readonly currency: string;
  /** Secret used to sign the fake notification. */
  readonly secret: string;
  /** Full URL of the webhook endpoint under test. */
  readonly target: string;
  readonly timeoutMs: number;
  readonly adapter: ProviderAdapter;
  readonly sender: HttpSender;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly probe: StateProbe | null;
  /** Longest time the probe is polled for a credit to land, in ms (0 = read once). */
  readonly probeWaitMs: number;
  /** Delay between two probe reads while waiting, in ms. */
  readonly probePollMs: number;
  /** Creates each order before its scenario runs, or null when not configured. */
  readonly setup: OrderSetup | null;
  /** Delay before the `late` scenario delivers, in milliseconds. */
  readonly lateDelayMs: number;
  /** Number of simultaneous deliveries used by the concurrent scenarios. */
  readonly concurrency: number;
}

export interface Scenario {
  readonly id: string;
  readonly description: string;
  /**
   * What the aggregator should report for this scenario's order. Defaults to
   * "paid, for the full amount". A forged webhook, for instance, announces a
   * payment that never happened: the aggregator says "unpaid".
   */
  settlement?(context: ScenarioContext): Settlement;
  run(context: ScenarioContext): Promise<ScenarioResult>;
}
