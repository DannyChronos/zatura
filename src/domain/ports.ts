import type { WebhookRequest } from './webhook.js';

export interface SendResult {
  readonly status: number;
  readonly durationMs: number;
}

export interface HttpSender {
  send(url: string, request: WebhookRequest, timeoutMs: number): Promise<SendResult>;
}

export interface Clock {
  now(): Date;
  sleep(ms: number): Promise<void>;
}

export interface ProbeState {
  readonly status: string;
  readonly creditCount: number;
}

export interface StateProbe {
  read(reference: string): Promise<ProbeState>;
}

/** What the payment aggregator will answer when the application asks it about the order. */
export interface Settlement {
  readonly status: 'paid' | 'unpaid' | 'declined';
  /** Amount the aggregator reports as paid, in the order currency. */
  readonly amount: number;
}

export interface PreparedOrder {
  readonly reference: string;
  readonly amount: number;
  readonly currency: string;
  readonly settlement: Settlement;
}

/**
 * Creates the order on the application side before a scenario delivers its
 * webhook. Needed when the server only credits orders it already knows.
 */
export interface OrderSetup {
  prepare(order: PreparedOrder): Promise<void>;
}

/** Unique payment identity. Decimal digits, so adapters can render numeric provider ids. */
export interface IdGenerator {
  next(): string;
}
