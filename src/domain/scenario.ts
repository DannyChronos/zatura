import type { Clock, HttpSender, IdGenerator, StateProbe } from './ports.js';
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
  /** Delay before the `late` scenario delivers, in milliseconds. */
  readonly lateDelayMs: number;
  /** Number of simultaneous deliveries used by the concurrent scenarios. */
  readonly concurrency: number;
}

export interface Scenario {
  readonly id: string;
  readonly description: string;
  run(context: ScenarioContext): Promise<ScenarioResult>;
}